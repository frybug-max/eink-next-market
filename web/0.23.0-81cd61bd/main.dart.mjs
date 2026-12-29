// Compiles a dart2wasm-generated main module from `source` which can then
// be instantiated via the `instantiate` method.
//
// `source` needs to be a `Response` object (or promise thereof) e.g. created
// via the `fetch()` JS API.
export async function compileStreaming(source) {
  const builtins = {builtins: ['js-string'], importedStringConstants: ''};
  return new CompiledApp(
      await _compileStreaming(source, builtins), builtins);
}

// Compiles a dart2wasm-generated wasm module from `bytes` which is then
// instantiable via the `instantiate` method.
export async function compile(bytes) {
  const builtins = {builtins: ['js-string'], importedStringConstants: ''};
  return new CompiledApp(await WebAssembly.compile(bytes, builtins), builtins);
}

let _isCompileStreamingSupported;
async function _compileStreaming(source, builtins) {
  _isCompileStreamingSupported ??= WebAssembly.compileStreaming(
    new Response(
      new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,2,23,1,14,119,97,115,109,58,106,115,45,115,116,114,105,110,103,4,99,97,115,116,0,0]),
      {headers: {'Content-Type': 'application/wasm'}},
    ),
    builtins,
  ).then(() => false, (e) => e instanceof WebAssembly.CompileError);
  if (await _isCompileStreamingSupported) {
    return WebAssembly.compileStreaming(source, builtins);
  }
  return WebAssembly.compile(await (await source).arrayBuffer(), builtins);
}

class CompiledApp {
  constructor(module, builtins) {
    this.module = module;
    this.builtins = builtins;
  }

  // The second argument is an options object containing:
  // `loadDeferredModules` is a JS function that takes an array of module names
  //   matching wasm files produced by the dart2wasm compiler. It also takes a
  //   callback that should be invoked for each loaded module with 2 arguments:
  //   (1) the module name, (2) the loaded module in a format supported by
  //   `WebAssembly.compile` or `WebAssembly.compileStreaming`. The callback
  //   returns a Promise that resolves when the module is instantiated.
  //   loadDeferredModules should return a Promise that resolves when all the
  //   modules have been loaded and the callback promises have resolved.
  // `loadDeferredId` is a JS function that takes load ID produced by the
  //   compiler when the `use-load-ids` option is passed. Each load ID maps to
  //   one or more wasm files as specified in the emitted JSON file. It also
  //   takes a callback that should be invoked for each loaded module with 2
  //   arguments: (1) the module name, (2) the loaded module in a format
  //   supported by `WebAssembly.compile` or `WebAssembly.compileStreaming`.
  //   The callback returns a Promise that resolves when the module is
  //   instantiated.
  //   loadDeferredId should return a Promise that resolves when all the
  //   modules have been loaded and the callback promises have resolved.
  async instantiate(additionalImports, {loadDeferredModules, loadDeferredId} = {}) {
    let dartInstance;

    // Prints to the console
    function printToConsole(value) {
      if (typeof dartPrint == "function") {
        dartPrint(value);
        return;
      }
      if (typeof console == "object" && typeof console.log != "undefined") {
        console.log(value);
        return;
      }
      if (typeof print == "function") {
        print(value);
        return;
      }

      throw "Unable to print message: " + value;
    }

    // A special symbol attached to functions that wrap Dart functions.
    const jsWrappedDartFunctionSymbol = Symbol("JSWrappedDartFunction");

    function finalizeWrapper(dartFunction, wrapped) {
      wrapped.dartFunction = dartFunction;
      wrapped[jsWrappedDartFunctionSymbol] = true;
      return wrapped;
    }

    // Imports
    const dart2wasm = {
            AB: x0 => new Int16Array(x0),
      AC: (o, start, length) => new Uint8ClampedArray(o.buffer, o.byteOffset + start, length),
      AD: x0 => x0.screen,
      AE: (o, p) => p in o,
      AF: x0 => x0.key,
      AG: (x0,x1) => x0.adoptText(x1),
      AH: (x0,x1) => x0.go(x1),
      AI: (x0,x1) => x0.getRandomValues(x1),
      AJ: (x0,x1) => { x0.onsuccess = x1 },
      AK: (x0,x1) => x0.createImageBitmap(x1),
      AL: x0 => x0.navigator,
      AM: x0 => x0.blob(),
      AN: x0 => x0.getVideoTracks(),
      AO: (x0,x1) => new ZXing.BrowserMultiFormatReader(x0,x1),
      AP: () => new BarcodeDetector(),
      AQ: x0 => x0.clientX,
      B: s => printToConsole(s),
      BB: (jsArray, jsArrayOffset, wasmArray, wasmArrayOffset, length) => {
        const getValue = dartInstance.exports.$wasmI16ArrayGet;
        for (let i = 0; i < length; i++) {
          jsArray[jsArrayOffset + i] = getValue(wasmArray, wasmArrayOffset + i);
        }
      },
      BC: (o, start, length) => new Uint8Array(o.buffer, o.byteOffset + start, length),
      BD: o => {
        if (o === null || o === undefined) return 0;
        if (typeof(o) === 'string') return 1;
        return 2;
      },
      BE: (x0,x1) => { x0.textContent = x1 },
      BF: x0 => x0.identifier,
      BG: x0 => x0.first(),
      BH: (x0,x1) => x0.querySelectorAll(x1),
      BI: () => globalThis.crypto,
      BJ: x0 => x0.result,
      BK: x0 => new Blob(x0),
      BL: (x0,x1) => x0.createElement(x1),
      BM: () => new FileReader(),
      BN: x0 => x0.getSettings(),
      BO: (x0,x1) => ({width: x0,height: x1}),
      BP: x0 => ({formats: x0}),
      BQ: (x0,x1) => { x0.ondragover = x1 },
      C: Function.prototype.call.bind(Number.prototype.toString),
      CB: x0 => new Uint16Array(x0),
      CC: (o, start, length) => new Int8Array(o.buffer, o.byteOffset + start, length),
      CD: x0 => x0.tabIndex,
      CE: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      CF: x0 => x0.touches,
      CG: x0 => x0.next(),
      CH: (x0,x1) => x0.removeProperty(x1),
      CI: l => new DataView(new ArrayBuffer(l)),
      CJ: x0 => x0.arrayBuffer(),
      CK: x0 => x0.close(),
      CL: (x0,x1) => x0.append(x1),
      CM: (x0,x1) => x0.readAsArrayBuffer(x1),
      CN: x0 => x0.facingMode,
      CO: (x0,x1,x2) => ({width: x0,height: x1,facingMode: x2}),
      CP: x0 => new BarcodeDetector(x0),
      CQ: (x0,x1) => { x0.ondragenter = x1 },
      D: Function.prototype.call.bind(BigInt.prototype.toString),
      DB: x0 => new Int32Array(x0),
      DC: (x0,x1) => x0.querySelector(x1),
      DD: (x0,x1) => x0.contains(x1),
      DE: x0 => x0.matches,
      DF: x0 => x0.pressure,
      DG: x0 => x0.current(),
      DH: (x0,x1) => x0.add(x1),
      DI: (a, i) => a.splice(i, 1),
      DJ: x0 => x0.terminate(),
      DK: (x0,x1) => { x0.src = x1 },
      DL: (x0,x1,x2) => x0.insertRule(x1,x2),
      DM: x0 => x0.result,
      DN: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      DO: x0 => x0.facingMode,
      DP: (x0,x1) => x0.detect(x1),
      DQ: (x0,x1) => { x0.ondrop = x1 },
      E: (exn) => {
        let stackString = exn.toString();
        let frames = stackString.split('\n');
        let drop = 4;
        if (frames[0].startsWith('Error')) {
            drop += 1;
        }
        return frames.slice(drop).join('\n');
      },
      EB: (jsArray, jsArrayOffset, wasmArray, wasmArrayOffset, length) => {
        const getValue = dartInstance.exports.$wasmI32ArrayGet;
        for (let i = 0; i < length; i++) {
          jsArray[jsArrayOffset + i] = getValue(wasmArray, wasmArrayOffset + i);
        }
      },
      EC: (x0,x1) => x0.item(x1),
      ED: x0 => x0.activeElement,
      EE: (x0,x1) => x0.matchMedia(x1),
      EF: x0 => x0.tiltY,
      EG: (x0,x1) => new Intl.v8BreakIterator(x0,x1),
      EH: x0 => x0.data,
      EI: a => a.pop(),
      EJ: (x0,x1) => x0.postMessage(x1),
      EK: x0 => x0.duration,
      EL: (x0,x1) => x0.add(x1),
      EM: (x0,x1,x2,x3) => x0.open(x1,x2,x3),
      EN: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      EO: x0 => x0.height,
      EP: x0 => x0.rawValue,
      EQ: x0 => x0.webkitGetAsEntry(),
      F: () => new Error().stack,
      FB: x0 => new Uint32Array(x0),
      FC: x0 => x0.length,
      FD: x0 => x0.parentNode,
      FE: x0 => x0.matches,
      FF: x0 => x0.tiltX,
      FG: x0 => x0.v8BreakIterator,
      FH: (x0,x1) => x0.removeAttribute(x1),
      FI: () => {
        return typeof process != "undefined" &&
               Object.prototype.toString.call(process) == "[object process]" &&
               process.platform == "win32"
      },
      FJ: (o, p, v) => o[p] = v,
      FK: (x0,x1) => ({frameIndex: x0,completeFramesOnly: x1}),
      FL: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      FM: x0 => x0.type,
      FN: (x0,x1) => { x0.onpause = x1 },
      FO: x0 => x0.width,
      FP: x0 => x0.format,
      FQ: x0 => x0.createReader(),
      G: s => JSON.stringify(s),
      GB: x0 => new Float32Array(x0),
      GC: (x0,x1) => x0.querySelectorAll(x1),
      GD: x0 => x0.tagName,
      GE: o => typeof o === 'function' && o[jsWrappedDartFunctionSymbol] === true,
      GF: x0 => x0.pointerType,
      GG: () => globalThis.Intl,
      GH: (x0,x1) => { x0.value = x1 },
      GI: () => {
        // On browsers return `globalThis.location.href`
        if (globalThis.location != null) {
          return globalThis.location.href;
        }
        return null;
      },
      GJ: x0 => ({type: x0}),
      GK: (x0,x1) => x0.decode(x1),
      GL: (x0,x1,x2) => x0.addEventListener(x1,x2),
      GM: x0 => x0.vendor,
      GN: (x0,x1) => { x0.onplay = x1 },
      GO: x0 => x0.attachStreamToVideo,
      GP: x0 => x0.y,
      GQ: () => new Blob(),
      H: Function.prototype.call.bind(Number.prototype.toString),
      HB: (jsArray, jsArrayOffset, wasmArray, wasmArrayOffset, length) => {
        const getValue = dartInstance.exports.$wasmF32ArrayGet;
        for (let i = 0; i < length; i++) {
          jsArray[jsArrayOffset + i] = getValue(wasmArray, wasmArrayOffset + i);
        }
      },
      HC: (x0,x1) => x0.getAttribute(x1),
      HD: x0 => x0.target,
      HE: f => f.dartFunction,
      HF: x0 => x0.pointerId,
      HG: (x0,x1) => x0.segment(x1),
      HH: (x0,x1) => { x0.value = x1 },
      HI: x0 => new WeakRef(x0),
      HJ: (x0,x1) => new Blob(x0,x1),
      HK: x0 => x0.image,
      HL: x0 => x0.preventDefault(),
      HM: (x0,x1,x2) => x0.insertBefore(x1,x2),
      HN: (x0,x1) => { x0.controls = x1 },
      HO: () => new Map(),
      HP: x0 => x0.x,
      HQ: (x0,x1,x2,x3) => x0.slice(x1,x2,x3),
      I: Function.prototype.call.bind(String.prototype.indexOf),
      IB: x0 => new Float64Array(x0),
      IC: x0 => x0.remove(),
      ID: x0 => x0.clientY,
      IE: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      IF: x0 => x0.getCoalescedEvents(),
      IG: x0 => x0.index,
      IH: x0 => x0.value,
      II: x0 => x0.deref(),
      IJ: x0 => globalThis.URL.createObjectURL(x0),
      IK: x0 => x0.close(),
      IL: x0 => x0.createRange(),
      IM: x0 => x0.id,
      IN: (x0,x1) => { x0.muted = x1 },
      IO: (x0,x1,x2) => x0.set(x1,x2),
      IP: x0 => x0.cornerPoints,
      IQ: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      J: (s, p, i) => s.lastIndexOf(p, i),
      JB: (jsArray, jsArrayOffset, wasmArray, wasmArrayOffset, length) => {
        const getValue = dartInstance.exports.$wasmF64ArrayGet;
        for (let i = 0; i < length; i++) {
          jsArray[jsArrayOffset + i] = getValue(wasmArray, wasmArrayOffset + i);
        }
      },
      JC: (x0,x1) => x0.appendChild(x1),
      JD: x0 => x0.clientX,
      JE: (wasmFunction,f) => finalizeWrapper(f, function(x0,x1) { return wasmFunction(f,arguments.length,x0,x1) }),
      JF: s => s.trimLeft(),
      JG: x0 => x0.next(),
      JH: x0 => x0.selectionDirection,
      JI: () => globalThis.WeakRef,
      JJ: x0 => new Worker(x0),
      JK: (x0,x1,x2,x3,x4) => ({type: x0,data: x1,premultiplyAlpha: x2,colorSpaceConversion: x3,preferAnimation: x4}),
      JL: (x0,x1) => x0.selectNode(x1),
      JM: x0 => x0.offsetHeight,
      JN: (x0,x1) => { x0.playsInline = x1 },
      JO: (x0,x1) => x0.querySelector(x1),
      JP: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      JQ: (x0,x1) => x0.file(x1),
      K: (exn) => {
        if (exn instanceof Error) {
          return exn.stack;
        } else {
          return null;
        }
      },
      KB: x0 => new ArrayBuffer(x0),
      KC: (x0,x1) => x0.append(x1),
      KD: (x0,x1,x2) => x0.addEventListener(x1,x2),
      KE: (p, s, f) => p.then(s, (e) => f(e, e === undefined)),
      KF: (x0,x1) => x0[x1],
      KG: x0 => x0.value,
      KH: x0 => x0.selectionStart,
      KI: () => new XMLHttpRequest(),
      KJ: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      KK: x0 => new window.ImageDecoder(x0),
      KL: x0 => x0.getSelection(),
      KM: x0 => x0.offsetWidth,
      KN: (x0,x1) => { x0.pointerEvents = x1 },
      KO: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      KP: (x0,x1,x2,x3) => x0.toBlob(x1,x2,x3),
      KQ: x0 => x0.fullPath,
      L: o => o === undefined,
      LB: (x0,x1,x2) => new Uint8Array(x0,x1,x2),
      LC: (x0,x1,x2,x3) => x0.setProperty(x1,x2,x3),
      LD: (x0,x1,x2) => x0.setAttribute(x1,x2),
      LE: (o, i) => o[i],
      LF: x0 => x0.index,
      LG: x0 => x0.done,
      LH: x0 => x0.selectionEnd,
      LI: (x0,x1,x2) => x0.open(x1,x2),
      LJ: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      LK: x0 => x0.name,
      LL: x0 => x0.removeAllRanges(),
      LM: x0 => x0.stopPropagation(),
      LN: (x0,x1) => { x0.transformOrigin = x1 },
      LO: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      LP: (x0,x1,x2,x3,x4,x5) => x0.drawImage(x1,x2,x3,x4,x5),
      LQ: x0 => x0.name,
      M: o => String(o),
      MB: (x0,x1,x2) => new DataView(x0,x1,x2),
      MC: x0 => x0.style,
      MD: (x0,x1) => x0.closest(x1),
      ME: o => o.length,
      MF: s => s.toUpperCase(),
      MG: (o, m, a) => o[m].apply(o, a),
      MH: x0 => x0.value,
      MI: (x0,x1) => x0.send(x1),
      MJ: (x0,x1) => { x0.onerror = x1 },
      MK: x0 => x0.repetitionCount,
      ML: (x0,x1) => x0.addRange(x1),
      MM: x0 => x0.disabled,
      MN: (x0,x1) => { x0.objectFit = x1 },
      MO: x0 => x0.head,
      MP: (x0,x1) => x0.getContext(x1),
      MQ: (a, l) => a.length = l,
      N: (c) =>
      queueMicrotask(() => dartInstance.exports.$invokeCallback(c)),
      NB: (o, p) => o[p],
      NC: x0 => x0.debugShowSemanticsNodes,
      ND: (ms, c) =>
      setTimeout(() => dartInstance.exports.$invokeCallback(c),ms),
      NE: o => {
        if (o === undefined) return 1;
        var type = typeof o;
        if (type === 'boolean') return 2;
        if (type === 'number') return 3;
        if (type === 'string') return 4;
        if (o instanceof Array) return 5;
        if (ArrayBuffer.isView(o)) {
          if (o instanceof Int8Array) return 6;
          if (o instanceof Uint8Array) return 7;
          if (o instanceof Uint8ClampedArray) return 8;
          if (o instanceof Int16Array) return 9;
          if (o instanceof Uint16Array) return 10;
          if (o instanceof Int32Array) return 11;
          if (o instanceof Uint32Array) return 12;
          if (o instanceof Float32Array) return 13;
          if (o instanceof Float64Array) return 14;
          if (o instanceof DataView) return 15;
        }
        if (o instanceof ArrayBuffer) return 16;
        // Feature check for `SharedArrayBuffer` before doing a type-check.
        if (globalThis.SharedArrayBuffer !== undefined &&
            o instanceof SharedArrayBuffer) {
            return 17;
        }
        if (o instanceof Promise) return 18;
        return 19;
      },
      NF: x0 => x0.pop(),
      NG: x0 => x0.iterator,
      NH: x0 => x0.selectionDirection,
      NI: x0 => x0.send(),
      NJ: (wasmFunction,f) => finalizeWrapper(f, function(x0,x1) { return wasmFunction(f,arguments.length,x0,x1) }),
      NK: x0 => x0.frameCount,
      NL: () => globalThis.window,
      NM: (x0,x1) => { x0.min = x1 },
      NN: (x0,x1) => { x0.width = x1 },
      NO: (x0,x1) => { x0.onerror = x1 },
      NP: x0 => x0.height,
      NQ: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      O: (x0,x1) => x0.didCreateEngineInitializer(x1),
      OB: (o) => new DataView(o.buffer, o.byteOffset, o.byteLength),
      OC: o => o,
      OD: (handle) => clearTimeout(handle),
      OE: x0 => x0.language,
      OF: x0 => x0.flags,
      OG: () => globalThis.Symbol,
      OH: x0 => x0.selectionStart,
      OI: x0 => x0.abort(),
      OJ: (o,s,v) => o[s] = v,
      OK: x0 => x0.selectedTrack,
      OL: (x0,x1) => { x0.innerText = x1 },
      OM: (x0,x1) => { x0.max = x1 },
      ON: (x0,x1) => { x0.height = x1 },
      OO: (x0,x1) => x0.removeChild(x1),
      OP: x0 => x0.width,
      OQ: (x0,x1) => x0.readEntries(x1),
      P: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      PB: Function.prototype.call.bind(Object.getOwnPropertyDescriptor(DataView.prototype, 'byteLength').get),
      PC: o => {
        if (o === undefined || o === null) return 0;
        if (typeof o === 'boolean') return 1;
        return 2;
      },
      PD: x0 => x0.maxTouchPoints,
      PE: (x0,x1,x2,x3) => x0.register(x1,x2,x3),
      PF: (a, s) => a.join(s),
      PG: (x0,x1) => new Intl.Segmenter(x0,x1),
      PH: x0 => x0.selectionEnd,
      PI: x0 => x0.readyState,
      PJ: () => Symbol("jsBoxedDartObjectProperty"),
      PK: x0 => x0.completed,
      PL: x0 => x0.offsetY,
      PM: (x0,x1) => { x0.disabled = x1 },
      PN: x0 => x0.getSupportedConstraints(),
      PO: (x0,x1) => { x0.onload = x1 },
      PP: (x0,x1) => { x0.src = x1 },
      PQ: x0 => x0.isDirectory,
      Q: (wasmFunction,f) => finalizeWrapper(f, function() { return wasmFunction(f,arguments.length) }),
      QB: o => o.byteOffset,
      QC: (x0,x1) => x0.warn(x1),
      QD: x0 => x0.platform,
      QE: () => globalThis.window.FinalizationRegistry,
      QF: (x0,x1) => x0.error(x1),
      QG: x0 => x0.Segmenter,
      QH: (x0,x1) => { x0.name = x1 },
      QI: x0 => x0.total,
      QJ: (x0,x1) => x0.call(x1),
      QK: x0 => x0.ready,
      QL: x0 => x0.offsetX,
      QM: (x0,x1) => { x0.scrollLeft = x1 },
      QN: x0 => ({ideal: x0}),
      QO: (x0,x1) => { x0.src = x1 },
      QP: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      QQ: (x0,x1) => x0[x1],
      R: (x0,x1) => ({initializeEngine: x0,autoStart: x1}),
      RB: o => o.buffer,
      RC: x0 => x0.console,
      RD: s => new Date(s * 1000).getTimezoneOffset() * 60,
      RE: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      RF: () => globalThis.console,
      RG: x0 => x0.buffer,
      RH: (x0,x1) => { x0.placeholder = x1 },
      RI: x0 => x0.loaded,
      RJ: (x0,x1) => { x0.onmessage = x1 },
      RK: x0 => x0.tracks,
      RL: x0 => x0.button,
      RM: (x0,x1) => { x0.spellcheck = x1 },
      RN: (x0,x1,x2) => ({width: x0,height: x1,deviceId: x2}),
      RO: (x0,x1) => { x0.crossOrigin = x1 },
      RP: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      RQ: x0 => x0.length,
      S: (wasmFunction,f) => finalizeWrapper(f, function(x0,x1) { return wasmFunction(f,arguments.length,x0,x1) }),
      SB: Function.prototype.call.bind(DataView.prototype.getUint8),
      SC: () => globalThis.window,
      SD: Date.now,
      SE: x0 => new window.FinalizationRegistry(x0),
      SF: s => s.trimRight(),
      SG: x0 => x0.wasmMemory,
      SH: (x0,x1) => { x0.autocomplete = x1 },
      SI: x0 => x0.upload,
      SJ: x0 => x0.data,
      SK: () => globalThis.window.ImageDecoder,
      SL: x0 => x0.classList,
      SM: (x0,x1) => { x0.disabled = x1 },
      SN: x0 => ({video: x0}),
      SO: (x0,x1) => { x0.lang = x1 },
      SP: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      SQ: x0 => x0.items,
      T: x0 => new Promise(x0),
      TB: (b, o) => new DataView(b, o),
      TC: (o, c) => o instanceof c,
      TD: (x0,x1) => x0.contains(x1),
      TE: (x0,x1) => x0.unregister(x1),
      TF: x0 => x0.blur(),
      TG: () => globalThis.window._flutter_skwasmInstance,
      TH: (x0,x1) => { x0.type = x1 },
      TI: x0 => x0.responseURL,
      TJ: Function.prototype.call.bind(DataView.prototype.getBigUint64),
      TK: () => new AbortController(),
      TL: (x0,x1) => { x0.height = x1 },
      TM: x0 => x0.port,
      TN: (x0,x1) => ({width: x0,height: x1}),
      TO: (x0,x1) => { x0.type = x1 },
      TP: (x0,x1) => { x0.oncancel = x1 },
      TQ: x0 => x0.dataTransfer,
      U: (x0,x1,x2) => x0.call(x1,x2),
      UB: (b, o, l) => new DataView(b, o, l),
      UC: (x0,x1) => x0.exec(x1),
      UD: (decoder, codeUnits) => decoder.decode(codeUnits),
      UE: x0 => x0.preventDefault(),
      UF: x0 => x0.button,
      UG: () => new TextDecoder(),
      UH: (x0,x1) => { x0.name = x1 },
      UI: x0 => x0.statusText,
      UJ: (x0,x1,x2,x3) => x0.putImageData(x1,x2,x3),
      UK: () => new Headers(),
      UL: (x0,x1) => { x0.width = x1 },
      UM: x0 => x0.hostname,
      UN: (x0,x1,x2) => ({width: x0,height: x1,facingMode: x2}),
      UO: (x0,x1) => { x0.defer = x1 },
      UP: (x0,x1) => { x0.onchange = x1 },
      UQ: x0 => x0.extraAssets,
      V: (constructor, args) => {
        const factoryFunction = constructor.bind.apply(
            constructor, [null, ...args]);
        return new factoryFunction();
      },
      VB: Function.prototype.call.bind(DataView.prototype.getFloat64),
      VC: x0 => x0.length,
      VD: () => new TextDecoder("utf-8", {fatal: true}),
      VE: x0 => x0.parent,
      VF: (x0,x1) => x0.prepend(x1),
      VG: (map, o, v) => map.set(o, v),
      VH: (x0,x1) => { x0.placeholder = x1 },
      VI: x0 => x0.getAllResponseHeaders(),
      VJ: x0 => x0.arrayBuffer(),
      VK: (x0,x1) => ({headers: x0,signal: x1}),
      VL: x0 => x0.style,
      VM: x0 => x0.location,
      VN: (x0,x1) => x0.getUserMedia(x1),
      VO: (x0,x1) => { x0.async = x1 },
      VP: x0 => x0.type,
      VQ: x0 => x0.fontManifest,
      W: x0 => new Array(x0),
      WB: o => {
        if (o === null || o === undefined) return 0;
        if (o instanceof Float64Array) return 1;
        return 2;
      },
      WC: (x0,x1) => { x0.lastIndex = x1 },
      WD: () => new TextDecoder("utf-8", {fatal: false}),
      WE: x0 => x0.timeStamp,
      WF: x0 => x0.parentElement,
      WG: (map, o) => map.get(o),
      WH: (x0,x1) => { x0.scrollTop = x1 },
      WI: x0 => x0.status,
      WJ: (x0,x1) => x0.transferFromImageBitmap(x1),
      WK: (x0,x1,x2) => x0.fetch(x1,x2),
      WL: x0 => x0.sheet,
      WM: (x0,x1,x2) => x0.open(x1,x2),
      WN: x0 => x0.deviceId,
      WO: (x0,x1) => { x0.id = x1 },
      WP: x0 => x0.lastModified,
      WQ: x0 => x0.assetManifest,
      X: o => [o],
      XB: Function.prototype.call.bind(DataView.prototype.setFloat64),
      XC: (s, m) => {
        try {
          return new RegExp(s, m);
        } catch (e) {
          return String(e);
        }
      },
      XD: (a, i, v) => a[i] = v,
      XE: (x0,x1) => x0.hasAttribute(x1),
      XF: x0 => x0.innerHeight,
      XG: () => new WeakMap(),
      XH: (x0,x1,x2) => x0.setSelectionRange(x1,x2),
      XI: x0 => x0.response,
      XJ: x0 => x0.rasterEndMilliseconds,
      XK: x0 => x0.getReader(),
      XL: x0 => x0.head,
      XM: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      XN: x0 => x0.getCapabilities(),
      XO: x0 => x0.videoHeight,
      XP: x0 => x0.name,
      XQ: x0 => x0.buildConfig,
      Y: (o0, o1) => [o0, o1],
      YB: (t, s) => t.set(s),
      YC: o => o instanceof RegExp,
      YD: (jsArray, jsArrayOffset, wasmArray, wasmArrayOffset, length) => {
        const setValue = dartInstance.exports.$wasmI8ArraySet;
        for (let i = 0; i < length; i++) {
          setValue(wasmArray, wasmArrayOffset + i, jsArray[jsArrayOffset + i]);
        }
      },
      YE: x0 => x0.type,
      YF: x0 => x0.innerWidth,
      YG: (d, digits) => d.toFixed(digits),
      YH: (x0,x1,x2) => x0.setSelectionRange(x1,x2),
      YI: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      YJ: x0 => x0.rasterStartMilliseconds,
      YK: x0 => x0.read(),
      YL: () => globalThis.document,
      YM: x0 => x0.getAllKeys(),
      YN: () => ({}),
      YO: x0 => x0.videoWidth,
      YP: (x0,x1) => x0.item(x1),
      YQ: x0 => x0.length,
      Z: (o0, o1, o2) => [o0, o1, o2],
      ZB: Function.prototype.call.bind(DataView.prototype.setFloat32),
      ZC: (string, times) => string.repeat(times),
      ZD: (jsArray, jsArrayOffset, wasmArray, wasmArrayOffset, length) => {
        const setValue = dartInstance.exports.$wasmI16ArraySet;
        for (let i = 0; i < length; i++) {
          setValue(wasmArray, wasmArrayOffset + i, jsArray[jsArrayOffset + i]);
        }
      },
      ZE: (x0,x1) => x0.getModifierState(x1),
      ZF: x0 => x0.height,
      ZG: x0 => x0.maxHeight,
      ZH: s => {
        if (/[[\]{}()*+?.\\^$|]/.test(s)) {
            s = s.replace(/[[\]{}()*+?.\\^$|]/g, '\\$&');
        }
        return s;
      },
      ZI: (x0,x1,x2,x3) => x0.addEventListener(x1,x2,x3),
      ZJ: x0 => x0.imageBitmaps,
      ZK: x0 => x0.abort(),
      ZL: x0 => x0.naturalHeight,
      ZM: x0 => x0.getAll(),
      ZN: (x0,x1) => x0.applyConstraints(x1),
      ZO: x0 => x0.stream,
      ZP: x0 => x0.length,
      ZQ: x0 => x0.getReader(),
      a: (o0, o1, o2, o3) => [o0, o1, o2, o3],
      aB: Function.prototype.call.bind(DataView.prototype.getFloat32),
      aC: x0 => x0.dotAll,
      aD: (jsArray, jsArrayOffset, wasmArray, wasmArrayOffset, length) => {
        const setValue = dartInstance.exports.$wasmI32ArraySet;
        for (let i = 0; i < length; i++) {
          setValue(wasmArray, wasmArrayOffset + i, jsArray[jsArrayOffset + i]);
        }
      },
      aE: x0 => x0.buttons,
      aF: x0 => x0.width,
      aG: x0 => x0.maxWidth,
      aH: x0 => x0.keyCode,
      aI: (x0,x1,x2,x3) => x0.removeEventListener(x1,x2,x3),
      aJ: (x0,x1) => { x0.height = x1 },
      aK: x0 => x0.value,
      aL: x0 => x0.naturalWidth,
      aM: (x0,x1) => { x0.onupgradeneeded = x1 },
      aN: (x0,x1) => { x0.whiteBalanceMode = x1 },
      aO: x0 => x0.play(),
      aP: x0 => x0.files,
      aQ: x0 => x0.value,
      b: (x0,x1,x2) => { x0[x1] = x2 },
      bB: o => {
        if (o === null || o === undefined) return 0;
        if (o instanceof Float32Array) return 1;
        return 2;
      },
      bC: x0 => x0.unicode,
      bD: (s) => +s,
      bE: x0 => x0.ctrlKey,
      bF: x0 => x0.clientHeight,
      bG: x0 => x0.minHeight,
      bH: (x0,x1) => x0.scrollIntoView(x1),
      bI: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      bJ: (x0,x1) => { x0.width = x1 },
      bK: x0 => x0.done,
      bL: (x0,x1) => { x0.pointerEvents = x1 },
      bM: (x0,x1) => x0.createObjectStore(x1),
      bN: x0 => x0.whiteBalanceMode,
      bO: x0 => x0.paused,
      bP: x0 => x0.target,
      bQ: x0 => x0.done,
      c: o => o,
      cB: Function.prototype.call.bind(DataView.prototype.getUint32),
      cC: x0 => x0.ignoreCase,
      cD: s => {
        if (!/^\s*[+-]?(?:Infinity|NaN|(?:\.\d+|\d+(?:\.\d*)?)(?:[eE][+-]?\d+)?)\s*$/.test(s)) {
          return NaN;
        }
        return parseFloat(s);
      },
      cE: x0 => x0.getBoundingClientRect(),
      cF: x0 => x0.clientWidth,
      cG: x0 => x0.minWidth,
      cH: x0 => x0.multiViewEnabled,
      cI: x0 => x0.withCredentials,
      cJ: x0 => x0.convertToBlob(),
      cK: x0 => x0.status,
      cL: (x0,x1) => { x0.src = x1 },
      cM: x0 => x0.indexedDB,
      cN: (x0,x1) => { x0.exposureMode = x1 },
      cO: (x0,x1,x2,x3) => x0.drawImage(x1,x2,x3),
      cP: (x0,x1) => x0.replaceChildren(x1),
      cQ: x0 => x0.read(),
      d: (o, p) => o[p],
      dB: o => {
        if (o === null || o === undefined) return 0;
        if (o instanceof Uint32Array) return 1;
        return 2;
      },
      dC: x0 => x0.multiline,
      dD: s => s.trim(),
      dE: x0 => x0.y,
      dF: x0 => x0.isConnected,
      dG: x0 => x0.debugSkipFontRetryDelay,
      dH: (x0,x1) => x0.replaceWith(x1),
      dI: (x0,x1) => { x0.timeout = x1 },
      dJ: (x0,x1,x2) => new ImageData(x0,x1,x2),
      dK: x0 => x0.body,
      dL: x0 => x0.src,
      dM: x0 => x0.canvasKitMaximumSurfaces,
      dN: x0 => x0.exposureMode,
      dO: (x0,x1,x2,x3,x4) => x0.getImageData(x1,x2,x3,x4),
      dP: (x0,x1,x2) => x0.setAttribute(x1,x2),
      dQ: x0 => x0.body,
      e: () => globalThis,
      eB: Function.prototype.call.bind(DataView.prototype.getInt32),
      eC: (string, token) => string.split(token),
      eD: x0 => x0.classList,
      eE: x0 => x0.x,
      eF: x0 => x0.head,
      eG: x0 => x0.status,
      eH: (x0,x1) => { x0.className = x1 },
      eI: (x0,x1,x2) => x0.setRequestHeader(x1,x2),
      eJ: (x0,x1) => x0.getContext(x1),
      eK: x0 => x0.ok,
      eL: x0 => x0.decode(),
      eM: x0 => x0.nextSibling,
      eN: (x0,x1) => { x0.focusMode = x1 },
      eO: (x0,x1,x2) => x0.readBarcodes(x1,x2),
      eP: (x0,x1) => { x0.accept = x1 },
      eQ: x0 => x0.assetBase,
      f: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      fB: o => {
        if (o === null || o === undefined) return 0;
        if (o instanceof Int32Array) return 1;
        return 2;
      },
      fC: o => o instanceof Array,
      fD: x0 => x0.relatedTarget,
      fE: x0 => x0.top,
      fF: (x0,x1) => { x0.content = x1 },
      fG: (jsArray, jsArrayOffset, wasmArray, wasmArrayOffset, length) => {
        const setValue = dartInstance.exports.$wasmF32ArraySet;
        for (let i = 0; i < length; i++) {
          setValue(wasmArray, wasmArrayOffset + i, jsArray[jsArrayOffset + i]);
        }
      },
      fH: (x0,x1) => { x0.tabIndex = x1 },
      fI: (x0,x1) => { x0.withCredentials = x1 },
      fJ: (x0,x1) => new OffscreenCanvas(x0,x1),
      fK: x0 => x0.signal,
      fL: (x0,x1,x2,x3) => x0.open(x1,x2,x3),
      fM: (x0,x1) => x0.debug(x1),
      fN: x0 => x0.focusMode,
      fO: x0 => x0.text,
      fP: (x0,x1) => { x0.multiple = x1 },
      fQ: x0 => x0.loader,
      g: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      gB: o => o instanceof Uint16Array,
      gC: (a, i) => a[i],
      gD: x0 => x0.hasFocus(),
      gE: x0 => x0.left,
      gF: (x0,x1) => { x0.name = x1 },
      gG: (jsArray, jsArrayOffset, wasmArray, wasmArrayOffset, length) => {
        const setValue = dartInstance.exports.$wasmF64ArraySet;
        for (let i = 0; i < length; i++) {
          setValue(wasmArray, wasmArrayOffset + i, jsArray[jsArrayOffset + i]);
        }
      },
      gH: (x0,x1) => { x0.action = x1 },
      gI: (x0,x1) => { x0.responseType = x1 },
      gJ: x0 => x0.allocationSize(),
      gK: () => globalThis.window,
      gL: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      gM: x0 => x0.hostElement,
      gN: x0 => x0.enumerateDevices(),
      gO: x0 => x0.format,
      gP: (x0,x1) => { x0.type = x1 },
      gQ: () => globalThis._flutter,
      h: (x0,x1) => ({addView: x0,removeView: x1}),
      hB: Function.prototype.call.bind(DataView.prototype.getUint16),
      hC: a => a.length,
      hD: x0 => x0.shiftKey,
      hE: x0 => x0.scrollTop,
      hF: (x0,x1) => x0.removeChild(x1),
      hG: (x0,x1,x2) => x0.set(x1,x2),
      hH: (x0,x1) => { x0.method = x1 },
      hI: (o, offsetInBytes, lengthInBytes) => {
        var dst = new ArrayBuffer(lengthInBytes);
        new Uint8Array(dst).set(new Uint8Array(o, offsetInBytes, lengthInBytes));
        return new DataView(dst);
      },
      hJ: (x0,x1) => x0.copyTo(x1),
      hK: (x0,x1,x2) => x0.append(x1,x2),
      hL: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      hM: x0 => x0.location,
      hN: x0 => x0.deviceId,
      hO: x0 => x0.bytes,
      hP: x0 => x0.sessionStorage,
      i: (l, r) => l === r,
      iB: o => o instanceof Int16Array,
      iC: (x0,x1) => x0.test(x1),
      iD: x0 => x0.body,
      iE: x0 => x0.offsetTop,
      iF: x0 => x0.firstChild,
      iG: x0 => x0.arrayBuffer(),
      iH: (x0,x1) => { x0.noValidate = x1 },
      iI: (a, s, e) => a.slice(s, e),
      iJ: (x0,x1) => { x0.height = x1 },
      iK: (x0,x1,x2) => x0.slice(x1,x2),
      iL: x0 => x0.send(),
      iM: (x0,x1) => x0.getModifierState(x1),
      iN: x0 => x0.kind,
      iO: x0 => x0.y,
      iP: (x0,x1,x2) => x0.addEventListener(x1,x2),
      j: x0 => x0.random(),
      jB: Function.prototype.call.bind(DataView.prototype.getInt16),
      jC: x0 => x0.userAgent,
      jD: x0 => x0.visibilityState,
      jE: x0 => x0.scrollLeft,
      jF: x0 => x0.viewConstraints,
      jG: o => {
        if (o === null || o === undefined) return 0;
        if (o instanceof ArrayBuffer) return 1;
        if (globalThis.SharedArrayBuffer !== undefined &&
            o instanceof SharedArrayBuffer) {
          return 2;
        }
        return 3;
      },
      jH: x0 => x0.click(),
      jI: o => o.byteLength,
      jJ: (x0,x1) => { x0.width = x1 },
      jK: x0 => x0.size,
      jL: x0 => x0.status,
      jM: x0 => x0.metaKey,
      jN: x0 => x0.mediaDevices,
      jO: x0 => x0.x,
      jP: x0 => x0.firstChild,
      k: o => o,
      kB: o => o instanceof Uint8ClampedArray,
      kC: x0 => x0.navigator,
      kD: (x0,x1,x2) => x0.removeEventListener(x1,x2),
      kE: x0 => x0.offsetLeft,
      kF: x0 => x0.hostElement,
      kG: (x0,x1) => x0.fetch(x1),
      kH: (x0,x1) => x0.getElementsByClassName(x1),
      kI: (x0,x1) => globalThis.crypto.subtle.digest(x0,x1),
      kJ: (x0,x1) => x0.toDataURL(x1),
      kK: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      kL: x0 => x0.response,
      kM: x0 => x0.altKey,
      kN: x0 => x0.facingMode,
      kO: x0 => x0.bottomLeft,
      kP: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      l: o => {
        if (o === undefined || o === null) return 0;
        if (typeof o === 'number') return 1;
        return 2;
      },
      lB: o => {
        if (o === null || o === undefined) return 0;
        if (o instanceof Uint8Array) return 1;
        return 2;
      },
      lC: Function.prototype.call.bind(String.prototype.toLowerCase),
      lD: x0 => x0.disconnect(),
      lE: x0 => x0.offsetParent,
      lF: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      lG: x0 => x0.fontFallbackBaseUrl,
      lH: (x0,x1) => x0.dispatchEvent(x1),
      lI: (x0,x1,x2,x3) => ({crv: x0,d: x1,kty: x2,x: x3}),
      lJ: (x0,x1,x2,x3) => x0.drawImage(x1,x2,x3),
      lK: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      lL: (x0,x1,x2) => x0.setRequestHeader(x1,x2),
      lM: x0 => x0.ctrlKey,
      lN: x0 => x0.mediaDevices,
      lO: x0 => x0.bottomRight,
      lP: x0 => x0.parentNode,
      m: () => globalThis.Math,
      mB: Function.prototype.call.bind(DataView.prototype.setInt32),
      mC: Object.is,
      mD: x0 => new Intl.Locale(x0),
      mE: x0 => x0.offsetY,
      mF: x0 => ({runApp: x0}),
      mG: (handle) => clearInterval(handle),
      mH: (x0,x1) => x0.createEvent(x1),
      mI: (x0,x1,x2) => globalThis.crypto.subtle.sign(x0,x1,x2),
      mJ: (x0,x1,x2,x3,x4,x5,x6,x7,x8,x9) => x0.drawImage(x1,x2,x3,x4,x5,x6,x7,x8,x9),
      mK: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      mL: (x0,x1) => { x0.responseType = x1 },
      mM: x0 => x0.isComposing,
      mN: () => globalThis.BarcodeDetector.getSupportedFormats(),
      mO: x0 => x0.topRight,
      mP: (x0,x1,x2) => x0.removeEventListener(x1,x2),
      n: (x0,x1,x2,x3) => x0.addEventListener(x1,x2,x3),
      nB: Function.prototype.call.bind(DataView.prototype.setUint32),
      nC: x0 => x0.vendor,
      nD: x0 => x0.region,
      nE: x0 => x0.offsetX,
      nF: Function.prototype.call.bind(DataView.prototype.getBigInt64),
      nG: (ms, c) =>
      setInterval(() => dartInstance.exports.$invokeCallback(c), ms),
      nH: (x0,x1,x2,x3) => x0.initEvent(x1,x2,x3),
      nI: (x0,x1,x2,x3,x4) => globalThis.crypto.subtle.importKey(x0,x1,x2,x3,x4),
      nJ: (x0,x1) => x0.getContext(x1),
      nK: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      nL: () => new XMLHttpRequest(),
      nM: x0 => x0.code,
      nN: x0 => x0.reset,
      nO: x0 => x0.topLeft,
      nP: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      o: b => !!b,
      oB: Function.prototype.call.bind(DataView.prototype.setInt16),
      oC: (x0,x1) => x0.createTextNode(x1),
      oD: x0 => x0.script,
      oE: (o, p, r) => o.replace(p, () => r),
      oF: Function.prototype.call.bind(DataView.prototype.setBigInt64),
      oG: () => Date.now(),
      oH: x0 => x0.readText(),
      oI: x0 => ({name: x0}),
      oJ: x0 => x0.displayHeight,
      oK: (x0,x1) => { x0.onabort = x1 },
      oL: x0 => new Blob(x0),
      oM: x0 => x0.repeat,
      oN: x0 => x0.stopContinuousDecode,
      oO: x0 => x0.position,
      oP: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      p: () => globalThis.document,
      pB: Function.prototype.call.bind(DataView.prototype.setUint16),
      pC: (x0,x1) => { x0.id = x1 },
      pD: x0 => x0.language,
      pE: (o, p, r) => o.replaceAll(p, () => r),
      pF: (o, start, length) => new BigInt64Array(o.buffer, o.byteOffset + start, length),
      pG: (x0,x1,x2,x3) => x0.pushState(x1,x2,x3),
      pH: x0 => x0.clipboard,
      pI: () => globalThis.window.isSecureContext,
      pJ: x0 => x0.format,
      pK: (x0,x1) => { x0.onerror = x1 },
      pL: (x0,x1) => x0.appendChild(x1),
      pM: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      pN: (wasmFunction,f) => finalizeWrapper(f, function(x0,x1) { return wasmFunction(f,arguments.length,x0,x1) }),
      pO: x0 => x0.isValid,
      pP: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      q: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      qB: Function.prototype.call.bind(DataView.prototype.setUint8),
      qC: (x0,x1) => { x0.nonce = x1 },
      qD: x0 => x0.languages,
      qE: x0 => x0.deltaMode,
      qF: () => typeof dartUseDateNowForTicks !== "undefined",
      qG: x0 => x0.history,
      qH: (x0,x1) => x0.writeText(x1),
      qI: () => globalThis.crypto.subtle,
      qJ: x0 => x0.height,
      qK: (x0,x1) => { x0.onload = x1 },
      qL: x0 => x0.remove(),
      qM: (x0,x1) => x0.key(x1),
      qN: (x0,x1,x2,x3) => x0.call(x1,x2,x3),
      qO: (x0,x1,x2,x3) => ({formats: x0,tryHarder: x1,tryRotate: x2,tryInvert: x3}),
      qP: (x0,x1) => { x0.display = x1 },
      r: (x0,x1) => x0.focus(x1),
      rB: Function.prototype.call.bind(DataView.prototype.setInt8),
      rC: x0 => x0.nonce,
      rD: (x0,x1) => x0.observe(x1),
      rE: x0 => x0.deltaY,
      rF: () => Date.now(),
      rG: x0 => x0.search,
      rH: x0 => x0.unlock(),
      rI: (x0,x1,x2) => x0.transaction(x1,x2),
      rJ: (x0,x1,x2,x3,x4) => x0.getImageData(x1,x2,x3,x4),
      rK: x0 => x0.responseText,
      rL: x0 => globalThis.URL.revokeObjectURL(x0),
      rM: x0 => x0.length,
      rN: x0 => x0.text,
      rO: (x0,x1,x2) => ({tryHarder: x0,tryRotate: x1,tryInvert: x2}),
      rP: (x0,x1) => { x0.draggable = x1 },
      s: () => ({}),
      sB: Function.prototype.call.bind(DataView.prototype.getInt8),
      sC: () => globalThis.window.flutterConfiguration,
      sD: (wasmFunction,f) => finalizeWrapper(f, function(x0,x1) { return wasmFunction(f,arguments.length,x0,x1) }),
      sE: x0 => x0.deltaX,
      sF: () => 1000 * performance.now(),
      sG: x0 => x0.location,
      sH: (x0,x1) => x0.lock(x1),
      sI: (x0,x1) => x0.objectStore(x1),
      sJ: x0 => x0.data,
      sK: (x0,x1) => { x0.onprogress = x1 },
      sL: x0 => x0.click(),
      sM: x0 => x0.localStorage,
      sN: x0 => x0.barcodeFormat,
      sO: () => globalThis.ZXingWASM,
      sP: (x0,x1) => { x0.target = x1 },
      t: (o, p, v) => o[p] = v,
      tB: o => {
        if (o === null || o === undefined) return 0;
        if (o instanceof Int8Array) return 1;
        return 2;
      },
      tC: (x0,x1) => x0.attachShadow(x1),
      tD: x0 => new ResizeObserver(x0),
      tE: x0 => x0.wheelDeltaY,
      tF: (x0,x1) => x0.requestAnimationFrame(x1),
      tG: x0 => x0.pathname,
      tH: x0 => x0.orientation,
      tI: (x0,x1) => x0.delete(x1),
      tJ: x0 => x0.naturalHeight,
      tK: (x0,x1) => x0.matchMedia(x1),
      tL: x0 => x0.body,
      tM: (x0,x1) => x0.removeItem(x1),
      tN: x0 => x0.rawBytes,
      tO: (x0,x1) => { x0.height = x1 },
      tP: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      u: () => [],
      uB: (o, start, length) => new Float64Array(o.buffer, o.byteOffset + start, length),
      uC: (x0,x1) => x0.createElement(x1),
      uD: (x0,x1) => x0.getPropertyValue(x1),
      uE: x0 => x0.wheelDeltaX,
      uF: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      uG: (x0,x1,x2,x3) => x0.replaceState(x1,x2,x3),
      uH: (x0,x1) => x0.querySelector(x1),
      uI: (x0,x1,x2) => x0.put(x1,x2),
      uJ: x0 => x0.naturalWidth,
      uK: x0 => x0.matches,
      uL: () => globalThis.document,
      uM: (x0,x1,x2) => x0.setItem(x1,x2),
      uN: x0 => x0.y,
      uO: (x0,x1) => { x0.width = x1 },
      uP: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      v: (a, i) => a.push(i),
      vB: (o, start, length) => new Float32Array(o.buffer, o.byteOffset + start, length),
      vC: x0 => x0.scale,
      vD: x0 => globalThis.parseFloat(x0),
      vE: x0 => x0.bottom,
      vF: x0 => x0.now(),
      vG: o => {
        const proto = Object.getPrototypeOf(o);
        return proto === Object.prototype || proto === null;
      },
      vH: (x0,x1) => { x0.title = x1 },
      vI: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      vJ: x0 => x0.displayWidth,
      vK: (o, p) => p in o,
      vL: (x0,x1) => { x0.download = x1 },
      vM: (x0,x1) => x0.getItem(x1),
      vN: x0 => x0.x,
      vO: x0 => x0.height,
      vP: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      w: x0 => new Int8Array(x0),
      wB: (o, start, length) => new Uint32Array(o.buffer, o.byteOffset + start, length),
      wC: x0 => x0.visualViewport,
      wD: (x0,x1) => x0.getComputedStyle(x1),
      wE: x0 => x0.right,
      wF: x0 => x0.performance,
      wG: o => Object.keys(o),
      wH: (x0,x1) => x0.vibrate(x1),
      wI: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      wJ: x0 => x0.width,
      wK: x0 => x0.groups,
      wL: (x0,x1) => { x0.href = x1 },
      wM: x0 => x0.getTracks(),
      wN: x0 => x0.resultPoints,
      wO: x0 => x0.width,
      wP: (wasmFunction,f) => finalizeWrapper(f, function(x0) { return wasmFunction(f,arguments.length,x0) }),
      x: (jsArray, jsArrayOffset, wasmArray, wasmArrayOffset, length) => {
        const getValue = dartInstance.exports.$wasmI8ArrayGet;
        for (let i = 0; i < length; i++) {
          jsArray[jsArrayOffset + i] = getValue(wasmArray, wasmArrayOffset + i);
        }
      },
      xB: (o, start, length) => new Int32Array(o.buffer, o.byteOffset + start, length),
      xC: x0 => x0.devicePixelRatio,
      xD: x0 => x0.documentElement,
      xE: x0 => x0.clientY,
      xF: x0 => new Uint8Array(x0),
      xG: x0 => x0.state,
      xH: x0 => x0.content,
      xI: (x0,x1) => { x0.onerror = x1 },
      xJ: x0 => x0.close(),
      xK: x0 => { globalThis.mobanCode = x0 },
      xL: (x0,x1) => x0.createElement(x1),
      xM: x0 => x0.stop(),
      xN: x0 => x0.message,
      xO: (x0,x1) => { x0.srcObject = x1 },
      xP: (x0,x1) => { x0.ondragleave = x1 },
      y: x0 => new Uint8Array(x0),
      yB: (o, start, length) => new Uint16Array(o.buffer, o.byteOffset + start, length),
      yC: x0 => x0.height,
      yD: x0 => x0.computedStyleMap(),
      yE: x0 => x0.clientX,
      yF: (x0,x1,x2) => x0.slice(x1,x2),
      yG: x0 => x0.hash,
      yH: x0 => x0.document,
      yI: x0 => x0.message,
      yJ: (x0,x1,x2,x3,x4,x5) => x0.createImageBitmap(x1,x2,x3,x4,x5),
      yK: () => globalThis.mobanCode,
      yL: (x0,x1) => x0.append(x1),
      yM: (x0,x1) => { x0.transform = x1 },
      yN: x0 => x0.videoElement,
      yO: x0 => ({willReadFrequently: x0}),
      yP: x0 => x0.preventDefault(),
      z: x0 => new Uint8ClampedArray(x0),
      zB: (o, start, length) => new Int16Array(o.buffer, o.byteOffset + start, length),
      zC: x0 => x0.width,
      zD: (x0,x1) => x0.get(x1),
      zE: x0 => x0.changedTouches,
      zF: (x0,x1) => x0.decode(x1),
      zG: x0 => x0.state,
      zH: (a, i) => a.splice(i, 1)[0],
      zI: x0 => x0.error,
      zJ: (x0,x1,x2) => x0.createImageBitmap(x1,x2),
      zK: x0 => x0.userAgent,
      zL: (x0,x1) => x0.fetch(x1),
      zM: x0 => x0.style,
      zN: x0 => x0.decodeContinuously,
      zO: (x0,x1,x2) => x0.getContext(x1,x2),
      zP: x0 => x0.clientY,

    };

    const baseImports = {
      _: dart2wasm,
      Math: Math,
      Date: Date,
      Object: Object,
      Array: Array,
      Reflect: Reflect,
      WebAssembly: {
        JSTag: WebAssembly.JSTag,
      },
      "": new Proxy({}, { get(_, prop) { return prop; } }),

    };

    

    dartInstance = await WebAssembly.instantiate(this.module, {
      ...baseImports,
      ...additionalImports,
      
    });

    return new InstantiatedApp(this, dartInstance);
  }
}

class InstantiatedApp {
  constructor(compiledApp, instantiatedModule) {
    this.compiledApp = compiledApp;
    this.instantiatedModule = instantiatedModule;
  }

  // Call the main function with the given arguments.
  invokeMain(...args) {
    this.instantiatedModule.exports.$invokeMain(args);
  }
}
