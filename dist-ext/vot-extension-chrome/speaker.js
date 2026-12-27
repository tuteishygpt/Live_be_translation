export function parseSpeakerDesc(raw) {
  if (typeof raw === "string" && raw.includes(":")) {
    const parts = raw.split(":");
    return {
      gender: parts[0] === "female" || parts[0] === "f" ? "female" : "male",
      genderIndex: Math.max(0, parseInt(parts[1] || "0", 10) || 0)
    };
  }
  const num = Math.max(0, parseInt(String(raw || "0"), 10) || 0);
  return { gender: num % 2 === 1 ? "female" : "male", genderIndex: Math.floor(num / 2) };
}
