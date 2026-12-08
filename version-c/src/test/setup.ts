import '@testing-library/jest-dom/vitest';
if (!(globalThis as { CSS?: unknown }).CSS) (globalThis as unknown as { CSS: { escape: (s: string) => string } }).CSS = { escape: (s: string) => s };

// jsdom has no canvas: return no context (Cara's orb then keeps its CSS fallback) instead of logging "not implemented".
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];
