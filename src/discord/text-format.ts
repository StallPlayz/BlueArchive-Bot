export function humanizeText(value: string): string {
  return value
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\bjp\b/gi, "JP")
    .replace(/\bkr\b/gi, "KR")
    .replace(/\btw\b/gi, "TW")
    .replace(/\bcn\b/gi, "CN")
    .replace(/'S\b/g, "'s")
    .trim();
}

export function titleCaseText(value: string): string {
  return humanizeText(value)
    .replace(/\b\w/g, (letter, index, text: string) => (
      text[index - 1] === "'" ? letter.toLowerCase() : letter.toUpperCase()
    ));
}

export function humanizeKey(value: string): string {
  return titleCaseText(value);
}
