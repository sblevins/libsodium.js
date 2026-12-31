"use strict";

import createLibsodium from "/*{{libsodium}}*/";

let libsodium;
const exports = {};

if (typeof globalThis.crypto === "undefined" || typeof globalThis.crypto.getRandomValues !== "function") {
  throw new Error("globalThis.crypto.getRandomValues is not available. The ESM build of libsodium requires a secure random source (available in all browsers and Node.js 19+).");
}

const getRandomValue = function() {
  var buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0] >>> 0;
};

const ready = createLibsodium({
  getRandomValue: getRandomValue
}).then(function (libsodiumModule) {
  libsodium = libsodiumModule;

  function libsodiumInit() {
    if (libsodium._sodium_init() < 0) {
      throw new Error("libsodium was not correctly initialized.");
    }

/*{{exports_here}}*/
  }

  libsodiumInit();
  if (!_self_test()) {
    throw new Error("Initialization self-test failed");
  }
});

// Upstream's self-test calls crypto_secretbox_easy(), which this build does not have.
// This opens "balls", the same message, sealed by upstream 0.8.4 to a key pair used nowhere else.
function _self_test() {
  var message = [98, 97, 108, 108, 115];
  var publicKey = _bytes_from_hex("22f8ddfd0c0555a8308c3e31c92f6befc88b94d5fa8916420b8c0ff0c9d2ea73");
  var privateKey = _bytes_from_hex("a42a16c741574d454c9e5875c055435629877a6de84ba952e1b4d42b141af978");
  var sealed = _bytes_from_hex("36163aebba4b0f54da77a5ad062e7ee783adb7744d1e4308486ba77475537f52c906fdefc1f57f604e33ca4d01e09a187d2d0a6afb");
  var opened = crypto_box_seal_open(sealed, publicKey, privateKey);
  return opened.length === message.length && message.every(function (byte, i) {
    return byte === opened[i];
  });
}

function _bytes_from_hex(hex) {
  return Uint8Array.from(hex.match(/../g), function (byte) {
    return parseInt(byte, 16);
  });
}

function AllocatedBuf(length, pool) {
  this.length = length;
  this.address = _malloc(length, pool);
}

AllocatedBuf.prototype.to_Uint8Array = function () {
  var result = new Uint8Array(this.length);
  result.set(
    libsodium.HEAPU8.subarray(this.address, this.address + this.length)
  );
  return result;
};

function _malloc_pool_buf(pool, size) {
  var buf = new AllocatedBuf(size, pool);
  pool.push(buf);
  return buf;
}

function _to_allocated_buf_address(pool, bytes) {
  var buf = _malloc_pool_buf(pool, bytes.length);
  libsodium.HEAPU8.set(bytes, buf.address);
  return buf.address;
}

function _malloc(length, pool) {
  var result = libsodium._malloc(length);
  if (result === 0) {
    _free_pool(pool);
    throw {
      message: "_malloc() failed",
      length: length
    };
  }
  return result;
}

function _free_pool(pool) {
  for (var i = 0; i < pool.length; i++) {
    var buf = pool[i];
    libsodium.HEAPU8.fill(0, buf.address, buf.address + buf.length);
    libsodium._free(buf.address);
  }
}

function _free_and_throw_error(address_pool, err) {
  _free_pool(address_pool);
  throw new Error(err);
}

function _free_and_throw_type_error(address_pool, err) {
  _free_pool(address_pool);
  throw new TypeError(err);
}

function _require_defined(address_pool, varValue, varName) {
  if (varValue === undefined || varValue === null) {
    _free_and_throw_type_error(
      address_pool,
      varName + " cannot be null or undefined"
    );
  }
}

function _any_to_Uint8Array(address_pool, varValue, varName) {
  _require_defined(address_pool, varValue, varName);
  if (varValue instanceof Uint8Array) {
    return varValue;
  }
  _free_and_throw_type_error(
    address_pool,
    "unsupported input type for " + varName
  );
}

/*{{wraps_here}}*/

exports.ready = ready;

export default exports;

export { ready };
