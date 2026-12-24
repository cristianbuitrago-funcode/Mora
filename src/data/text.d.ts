export function plain(s: string): string;
export function slugify(s: string): string;
export function searchTokens(title: string, labels?: string[]): string[];
export function postIdFromPath(path: string): string;
export function postPath(id: string): string;
export function pagePath(id: string): string;
export function excerptOf(text: string, max?: number): string;
