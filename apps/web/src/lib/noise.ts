/** A number between -1 and 1 that looks random but is the same every time, so the server and the browser agree on it. */
export const noise = (index: number, salt: number) => {
  const wave = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43_758.5453;

  return (wave - Math.floor(wave)) * 2 - 1;
};
