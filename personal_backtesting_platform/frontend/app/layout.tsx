import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Backtest Lab',
  description: 'Personal trading research and backtesting platform',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
