// WARNING: stands in for ndarray-pixels, which loads sharp; the Worker and the CLI bundle alias it here.
const unsupported = () => {
  throw new Error(
    "Texture pixels are not decoded by the glTF steps; resize or compress textures with the compress-textures recipe.",
  );
};

export const getPixels = unsupported;

export const savePixels = unsupported;
