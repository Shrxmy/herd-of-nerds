# Playbook: Systems & Emulator Engineering

Goal: Write fast, clean, spec-accurate low-level code (C/C++/Rust, retro
console emulators, GPU/shader pipelines, OS/binary tooling) with zero guesswork.

## Steps
1. **Research the spec first (`research-first`).**
   - Never guess hardware registers, instruction encodings, memory maps,
     interrupt timings, or GPU/shader quirks from memory.
   - Check primary docs, hardware wikis (e.g., GBATEK, Pan Docs, Switchbrew,
     VitaSDK/HENkaku docs), and reputable reference emulators; credit upstream
     sources cleanly.
2. **Define the invariant & test vector.**
   - Before touching CPU/GPU/MMIO/audio code, identify the deterministic test:
     unit test, test ROM, shader/frame dump, or register/cycle trace.
3. **Implement with systems discipline (`narrow-diff`, `deslop`).**
   - Zero unnecessary abstractions or dependencies.
   - Zero compiler/clippy warnings; no lazy `.unwrap()`/`panic!` in production
     emulator loops.
   - Comment the *why* (hardware quirks, undocumented edge cases), not the
     obvious.
4. **Verify deterministically (`prove-it-works`).**
   - Build cleanly (0 warnings), run unit/integration tests, and verify output
     against the test vector or rendered frame/trace.
   - Check performance impact if in a hot loop (frame time / allocations).
