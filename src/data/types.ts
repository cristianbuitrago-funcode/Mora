export type Status = 'draft' | 'published';
export interface PostSummary {
  id: string; path: string; title: string; excerpt: string; cover: string;
  author: string; category: string; labels: string[]; publishedAt: number; updatedAt: number;
}
export interface Post extends PostSummary { html: string; status: Status }
/** kind "article": HTML saneado. "interactive": HTML con scripts, aislado en un iframe sin acceso al sitio.
 *  "clock": reloj mundial nativo, con el HTML como texto complementario. */
export interface Page { id: string; path: string; title: string; html: string; kind: 'article' | 'interactive' | 'clock'; status: Status; updatedAt: number }
export interface Category { id: string; name: string }
export interface NavItem { label: string; path: string; main?: boolean }
export interface Banner { image: string; alt: string; link?: string }
export interface Settings {
  siteName: string; tagline: string; description: string; email: string; commentsEnabled: boolean;
  socials: { label: string; url: string }[]; categories: Category[]; nav: NavItem[]; banners: Banner[];
}
export interface Comment { id: string; postId: string; name: string; text: string; uid: string; official: boolean; status: 'visible' | 'hidden'; createdAt: number }
export interface PostQuery { category?: string; label?: string; search?: string }
