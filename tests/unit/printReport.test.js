import { describe, it, expect } from "vitest"
import { escapeHtml } from "../../src/utils/printReport"

describe("escapeHtml (AN-05)", () => {
  it("neutralise une balise injectée dans un nom", () => {
    const evil = `<img src=x onerror="alert(1)">`
    const out = escapeHtml(evil)
    expect(out).not.toContain("<")
    expect(out).not.toContain('"')
    expect(out).toBe("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;")
  })
  it("garde le texte arabe intact", () => {
    expect(escapeHtml("محمد بن علي")).toBe("محمد بن علي")
  })
  it("gère null, undefined et nombres", () => {
    expect(escapeHtml(null)).toBe("")
    expect(escapeHtml(undefined)).toBe("")
    expect(escapeHtml(20)).toBe("20")
  })
  it("échappe & et '", () => {
    expect(escapeHtml("a & b's")).toBe("a &amp; b&#39;s")
  })
})
