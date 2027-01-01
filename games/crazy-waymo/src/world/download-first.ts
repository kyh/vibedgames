import { fetchWorldAhead } from "./world-fetch.ts";

const params = new URLSearchParams(window.location.search);

if (!["bake", "editor", "map"].some((other) => params.has(other))) {
  fetchWorldAhead();
}
