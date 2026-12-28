# Фанемізатар

Беларускі тэкст → націскі → IPA → сімвалы галасавой мадэлі. Гэта тая ж бібліятэка
`be-phonemizer`, на якой навучалася мадэль, сабраная ў WebAssembly для пашырэння.

```bash
rustup target add wasm32-unknown-unknown
RUSTFLAGS="-C target-feature=+simd128" cargo build --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/be_phonemizer.wasm \
  ../dist-ext/vot-extension-chrome/smallbe/phonemizer/
```

Версія 0.4.1: `normalize` піша словамі лічбы, даты, адзінкі, скароты і лацінку.

Ад зыходнай бібліятэкі адрозніваецца толькі тым, што слоўнікі не ўбудаваныя, а
загружаюцца асобна (`Frontend::new`), і што замест модуля для Python ёсць `src/wasm.rs`.
Слоўнікі ляжаць у `dist-ext/vot-extension-chrome/smallbe/phonemizer/`.

Ліцэнзія: LGPL-3.0-only (`LICENSE.md`). Крыніцы: idegterov/belg2p-rs, Belarus/BelG2P,
Belarus/BelVoice (LGPL-3.0), Belarus/GrammarDB (CC BY-SA 4.0), molind/uholas-tts (MIT,
`LICENSE-uholas`; `data/gender.bin` CC BY-SA 4.0).
