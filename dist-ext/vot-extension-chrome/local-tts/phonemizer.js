// Абалонка над фанемізатарам у WebAssembly (зыходны код у папцы phonemizer).
const DATA_FILES = [
  "dictionary.fst",
  "stresses-stat.dawg2",
  "stresses-nohomographs.dawg2",
  "stress_ml.safetensors",
  "stress_ml_config.json",
];

export async function createPhonemizer(readBytes) {
  const [code, ...files] = await Promise.all(
    ["be_phonemizer.wasm", ...DATA_FILES].map((name) =>
      readBytes(`phonemizer/${name}`),
    ),
  );
  const { instance } = await WebAssembly.instantiate(code);
  const wasm = instance.exports;

  function call(name, chunks, ...args) {
    const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const pointer = wasm.allocate(length);
    let offset = pointer;
    for (const chunk of chunks) {
      // Памяць магла вырасці, таму кожны раз бярэцца нанова.
      new Uint8Array(wasm.memory.buffer).set(chunk, offset);
      offset += chunk.length;
    }
    const size = wasm[name](pointer, length, ...args);
    const reply = new Uint8Array(
      wasm.memory.buffer,
      wasm.answer(),
      Math.abs(size),
    ).slice();
    if (size < 0) throw new Error(new TextDecoder().decode(reply));
    return reply;
  }

  const encode = (text) => [new TextEncoder().encode(text)];
  call("load", files, ...files.slice(0, -1).map((file) => file.length));

  return {
    addWord: (word) => void call("add_word", encode(word)),
    /** Лічбы, даты, адзінкі, скароты і лацінка словамі. */
    normalize: (text) =>
      new TextDecoder().decode(call("normalize", encode(text))),
    stress: (text) => new TextDecoder().decode(call("stress", encode(text))),
    /** Тэкст бярэцца як напісаны, спачатку патрэбны normalize.
     *  Нумары сімвалаў мадэлі і націскі (0, 1 або 2). */
    phonemize(text) {
      const pairs = call("phonemize", encode(text));
      const count = pairs.length / 2;
      const ids = new BigInt64Array(count);
      const stress = new BigInt64Array(count);
      for (let i = 0; i < count; i++) {
        ids[i] = BigInt(pairs[2 * i]);
        stress[i] = BigInt(pairs[2 * i + 1]);
      }
      return { ids, stress };
    },
  };
}
