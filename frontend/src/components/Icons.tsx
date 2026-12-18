// Inline-Stroke-Icons aus dem Design-Canvas.
type P = { className?: string }
const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }

export const Shield = ({ className }: P) => (<svg viewBox="0 0 24 24" className={className} {...base}><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z" /><path d="M9 12l2 2 4-4" /></svg>)
export const Cart = ({ className }: P) => (<svg viewBox="0 0 24 24" className={className} {...base}><path d="M6 6h15l-2 9H8z" /><path d="M6 6L5 3H2" /><circle cx="9" cy="20" r="1.5" /><circle cx="18" cy="20" r="1.5" /></svg>)
export const SendIcon = ({ className }: P) => (<svg viewBox="0 0 24 24" className={className} {...base}><path d="M7 17L17 7M9 7h8v8" /></svg>)
export const Receive = ({ className }: P) => (<svg viewBox="0 0 24 24" className={className} {...base}><path d="M17 7L7 17M15 17H7V9" /></svg>)
export const Swap = ({ className }: P) => (<svg viewBox="0 0 24 24" className={className} {...base}><path d="M7 10l5-5 5 5M7 14l5 5 5-5" /></svg>)
export const Home = ({ className }: P) => (<svg viewBox="0 0 24 24" className={className} {...base}><path d="M3 11l9-7 9 7v9H3z" /></svg>)
export const List = ({ className }: P) => (<svg viewBox="0 0 24 24" className={className} {...base}><path d="M4 6h16M4 12h16M4 18h10" /></svg>)
export const Alert = ({ className }: P) => (<svg viewBox="0 0 24 24" className={className} {...base}><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.5v.5" /></svg>)
export const Chevron = ({ className }: P) => (<svg viewBox="0 0 24 24" className={className} {...base}><path d="M9 6l6 6-6 6" /></svg>)
