/**
 * Generate a random access code in the format: APE + 6 digits
 * Example: APE123456
 */
export function generateAccessCode(): string {
  const randomDigits = Math.floor(100000 + Math.random() * 900000).toString()
  return `APE${randomDigits}`
}



