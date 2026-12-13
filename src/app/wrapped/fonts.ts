import { Anton, Kanit, Noto_Serif_Thai, Space_Mono } from 'next/font/google';

// Display numbers (latin only)
export const anton = Anton({ weight: '400', subsets: ['latin'], variable: '--font-wr-anton', display: 'swap' });
// Thai display headings
export const kanit = Kanit({
  weight: ['400', '600', '800', '900'],
  subsets: ['thai', 'latin'],
  variable: '--font-wr-kanit',
  display: 'swap',
});
// Editorial serif captions
export const serifThai = Noto_Serif_Thai({
  weight: ['400', '600'],
  subsets: ['thai', 'latin'],
  variable: '--font-wr-serif',
  display: 'swap',
});
// Passport machine-readable lines
export const spaceMono = Space_Mono({ weight: ['400', '700'], subsets: ['latin'], variable: '--font-wr-mono', display: 'swap' });

export const wrappedFontVars = `${anton.variable} ${kanit.variable} ${serifThai.variable} ${spaceMono.variable}`;
