var f = Object.defineProperty;
var n = (e, a) => {
  for (var b in a) f(e, b, { get: a[b], enumerable: !0 });
};
export { n as a };
