// Tiny uuid — tránh phụ thuộc
import { randomUUID } from "crypto"
export function uuidv4(): string {
  return randomUUID()
}
