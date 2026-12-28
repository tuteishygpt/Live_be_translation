//! Exports for the browser: plain functions, no JavaScript imports.
//!
//! Strings are UTF-8. A call returns the length of its answer, which stays at
//! `answer()` until the next call; a negative length marks an error message.
use crate::frontend::Frontend;
use std::cell::RefCell;

thread_local! {
    static FRONTEND: RefCell<Option<Frontend>> = const { RefCell::new(None) };
    static ANSWER: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

fn reply(result: Result<Vec<u8>, String>) -> i32 {
    let (bytes, sign) = match result {
        Ok(bytes) => (bytes, 1),
        Err(message) => (message.into_bytes(), -1),
    };
    let length = bytes.len() as i32 * sign;
    ANSWER.with(|answer| *answer.borrow_mut() = bytes);
    length
}

fn with_frontend<T>(run: impl FnOnce(&mut Frontend) -> Result<T, String>) -> Result<T, String> {
    FRONTEND.with(|cell| {
        let mut frontend = cell.borrow_mut();
        run(frontend.as_mut().ok_or("the dictionaries are not loaded")?)
    })
}

/// # Safety
/// `pointer` must come from [`allocate`] with the same `length`, already filled in.
unsafe fn take_bytes(pointer: *mut u8, length: usize) -> Vec<u8> {
    unsafe { Vec::from_raw_parts(pointer, length, length) }
}

/// # Safety
/// See [`take_bytes`].
unsafe fn take_text(pointer: *mut u8, length: usize) -> Result<String, String> {
    let bytes = unsafe { take_bytes(pointer, length) };
    String::from_utf8(bytes).map_err(|error| error.to_string())
}

/// Memory for an argument; the call that receives the pointer frees it.
#[no_mangle]
pub extern "C" fn allocate(length: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; length].into_boxed_slice()).cast()
}

#[no_mangle]
pub extern "C" fn answer() -> *const u8 {
    ANSWER.with(|answer| answer.borrow().as_ptr())
}

/// Takes the five data files, joined in the order of [`Frontend::new`].
///
/// # Safety
/// See [`take_bytes`]; the sizes must add up to `length`.
#[no_mangle]
pub unsafe extern "C" fn load(
    pointer: *mut u8,
    length: usize,
    dictionary: usize,
    homographs: usize,
    words: usize,
    weights: usize,
) -> i32 {
    let bytes = unsafe { take_bytes(pointer, length) };
    let (dictionary, rest) = bytes.split_at(dictionary);
    let (homographs, rest) = rest.split_at(homographs);
    let (words, rest) = rest.split_at(words);
    let (weights, config) = rest.split_at(weights);
    reply(
        std::str::from_utf8(config)
            .map_err(|error| error.to_string())
            .and_then(|config| Frontend::new(dictionary, homographs, words, weights, config))
            .map(|frontend| {
                FRONTEND.with(|cell| *cell.borrow_mut() = Some(frontend));
                Vec::new()
            }),
    )
}

/// Adds a word with marked stress; it wins over the dictionaries.
///
/// # Safety
/// See [`take_bytes`].
#[no_mangle]
pub unsafe extern "C" fn add_word(pointer: *mut u8, length: usize) -> i32 {
    let word = unsafe { take_text(pointer, length) };
    reply(word.and_then(|word| {
        with_frontend(|frontend| frontend.stress_mut().add_word(&word).map_err(|e| e.to_string()))?;
        Ok(Vec::new())
    }))
}

/// The text with numbers, dates, units, abbreviations and foreign words written out as they are read.
///
/// # Safety
/// See [`take_bytes`].
#[no_mangle]
pub unsafe extern "C" fn normalize(pointer: *mut u8, length: usize) -> i32 {
    let text = unsafe { take_text(pointer, length) };
    reply(text.and_then(|text| with_frontend(|frontend| Ok(frontend.normalize(&text).into_bytes()))))
}

/// Symbols of a text as it is written: [`normalize`] goes first, before the text is cut into sentences.
/// Two bytes for every symbol: its id and its stress (0, 1 or 2).
///
/// # Safety
/// See [`take_bytes`].
#[no_mangle]
pub unsafe extern "C" fn phonemize(pointer: *mut u8, length: usize) -> i32 {
    let text = unsafe { take_text(pointer, length) };
    reply(text.and_then(|text| {
        let tokens = with_frontend(|frontend| frontend.phonemize_as_written(&text, false))?.tokens;
        Ok(tokens
            .ids
            .iter()
            .zip(&tokens.stress)
            .flat_map(|(&id, &stress)| [id as u8, stress])
            .collect())
    }))
}

/// The text as it is written with stress marks, for checks.
///
/// # Safety
/// See [`take_bytes`].
#[no_mangle]
pub unsafe extern "C" fn stress(pointer: *mut u8, length: usize) -> i32 {
    let text = unsafe { take_text(pointer, length) };
    reply(text.and_then(|text| with_frontend(|frontend| Ok(frontend.stressed_as_written(&text).into_bytes()))))
}
