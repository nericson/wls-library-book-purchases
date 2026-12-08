export function decode(data, encoding) {
  const name = String(encoding || "windows-1252").replace(
    /^cp(125[0-8])$/i,
    "windows-$1",
  );
  return new TextDecoder(name).decode(data);
}
