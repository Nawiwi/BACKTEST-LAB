/**
 * Backtest Lab v0.3 instrument catalogue.
 *
 * Instrument identity is deliberately explicit: a futures contract, a crypto
 * perpetual, a spot FX pair, and a stock must never share an identity just
 * because their symbols or underlying assets look similar.
 *
 * Null tick/value fields mean "not configured yet" and must not be guessed by
 * the simulator. Provider-specific symbols are stored separately from the
 * user's display symbol.
 */

export type InstrumentType = 'FUTURE' | 'PERPETUAL' | 'FOREX' | 'STOCK';

export type ValueModel =
  | 'FIXED_CURRENCY_PER_POINT_PER_CONTRACT'
  | 'BASE_UNITS_PER_PRICE_MOVE'
  | 'FX_CONVERSION_REQUIRED'
  | 'CURRENCY_PER_SHARE';

export type InstrumentDefinition = {
  /** Stable unique ID, including venue/contract where relevant. */
  id: string;
  type: InstrumentType;
  symbol: string;
  name: string;
  venue: string;
  provider: 'CSV' | 'BINANCE' | 'BYBIT' | 'MANUAL';
  providerSymbol: string | null;
  quoteCurrency: string;
  tickSize: number | null;
  valueModel: ValueModel;
  /** Currency value of a 1.0 price move for one contract/share/unit. */
  valuePerPoint: number | null;
  quantityLabel: string;
  tradingHours: 'EXCHANGE_SESSION' | '24_7' | 'FX_WEEKDAY' | 'US_EQUITY_SESSION';
  notes: string;
};

export const INSTRUMENTS: InstrumentDefinition[] = [
  { id: 'CME:NQ', type: 'FUTURE', symbol: 'NQ', name: 'E-mini Nasdaq-100', venue: 'CME', provider: 'CSV', providerSymbol: null, quoteCurrency: 'USD', tickSize: 0.25, valueModel: 'FIXED_CURRENCY_PER_POINT_PER_CONTRACT', valuePerPoint: 20, quantityLabel: 'contracts', tradingHours: 'EXCHANGE_SESSION', notes: 'Traditional exchange-traded futures; expiry and rollover apply.' },
  { id: 'CME:MNQ', type: 'FUTURE', symbol: 'MNQ', name: 'Micro E-mini Nasdaq-100', venue: 'CME', provider: 'CSV', providerSymbol: null, quoteCurrency: 'USD', tickSize: 0.25, valueModel: 'FIXED_CURRENCY_PER_POINT_PER_CONTRACT', valuePerPoint: 2, quantityLabel: 'contracts', tradingHours: 'EXCHANGE_SESSION', notes: 'Traditional exchange-traded futures; expiry and rollover apply.' },
  { id: 'COMEX:GC', type: 'FUTURE', symbol: 'GC', name: 'Gold Futures', venue: 'COMEX', provider: 'CSV', providerSymbol: null, quoteCurrency: 'USD', tickSize: 0.1, valueModel: 'FIXED_CURRENCY_PER_POINT_PER_CONTRACT', valuePerPoint: 100, quantityLabel: 'contracts', tradingHours: 'EXCHANGE_SESSION', notes: 'Traditional gold futures; expiry and rollover apply.' },
  { id: 'COMEX:MGC', type: 'FUTURE', symbol: 'MGC', name: 'Micro Gold Futures', venue: 'COMEX', provider: 'CSV', providerSymbol: null, quoteCurrency: 'USD', tickSize: 0.1, valueModel: 'FIXED_CURRENCY_PER_POINT_PER_CONTRACT', valuePerPoint: 10, quantityLabel: 'contracts', tradingHours: 'EXCHANGE_SESSION', notes: 'Traditional micro gold futures; expiry and rollover apply.' },
  { id: 'CME:ES', type: 'FUTURE', symbol: 'ES', name: 'E-mini S&P 500', venue: 'CME', provider: 'CSV', providerSymbol: null, quoteCurrency: 'USD', tickSize: 0.25, valueModel: 'FIXED_CURRENCY_PER_POINT_PER_CONTRACT', valuePerPoint: 50, quantityLabel: 'contracts', tradingHours: 'EXCHANGE_SESSION', notes: 'Traditional exchange-traded futures; expiry and rollover apply.' },
  { id: 'CME:MES', type: 'FUTURE', symbol: 'MES', name: 'Micro E-mini S&P 500', venue: 'CME', provider: 'CSV', providerSymbol: null, quoteCurrency: 'USD', tickSize: 0.25, valueModel: 'FIXED_CURRENCY_PER_POINT_PER_CONTRACT', valuePerPoint: 5, quantityLabel: 'contracts', tradingHours: 'EXCHANGE_SESSION', notes: 'Traditional exchange-traded futures; expiry and rollover apply.' },

  { id: 'BINANCE:BTCUSDT-PERP', type: 'PERPETUAL', symbol: 'BTCUSDT', name: 'Bitcoin USDT Perpetual', venue: 'Binance USDⓈ-M', provider: 'BINANCE', providerSymbol: 'BTCUSDT', quoteCurrency: 'USDT', tickSize: null, valueModel: 'BASE_UNITS_PER_PRICE_MOVE', valuePerPoint: 1, quantityLabel: 'BTC units', tradingHours: '24_7', notes: 'Crypto perpetual swap; no expiry. Funding, fees and exchange quantity rules apply.' },
  { id: 'BINANCE:ETHUSDT-PERP', type: 'PERPETUAL', symbol: 'ETHUSDT', name: 'Ethereum USDT Perpetual', venue: 'Binance USDⓈ-M', provider: 'BINANCE', providerSymbol: 'ETHUSDT', quoteCurrency: 'USDT', tickSize: null, valueModel: 'BASE_UNITS_PER_PRICE_MOVE', valuePerPoint: 1, quantityLabel: 'ETH units', tradingHours: '24_7', notes: 'Crypto perpetual swap; no expiry. Funding, fees and exchange quantity rules apply.' },
  { id: 'BYBIT:BTCUSDT-PERP', type: 'PERPETUAL', symbol: 'BTCUSDT', name: 'Bitcoin USDT Perpetual', venue: 'Bybit USDT Perpetual', provider: 'BYBIT', providerSymbol: 'BTCUSDT', quoteCurrency: 'USDT', tickSize: null, valueModel: 'BASE_UNITS_PER_PRICE_MOVE', valuePerPoint: 1, quantityLabel: 'BTC units', tradingHours: '24_7', notes: 'Separate Bybit contract and data series; do not merge with Binance.' },
  { id: 'BYBIT:ETHUSDT-PERP', type: 'PERPETUAL', symbol: 'ETHUSDT', name: 'Ethereum USDT Perpetual', venue: 'Bybit USDT Perpetual', provider: 'BYBIT', providerSymbol: 'ETHUSDT', quoteCurrency: 'USDT', tickSize: null, valueModel: 'BASE_UNITS_PER_PRICE_MOVE', valuePerPoint: 1, quantityLabel: 'ETH units', tradingHours: '24_7', notes: 'Separate Bybit contract and data series; do not merge with Binance.' },

  { id: 'FX:EURUSD', type: 'FOREX', symbol: 'EURUSD', name: 'Euro / US Dollar', venue: 'OTC FX', provider: 'CSV', providerSymbol: null, quoteCurrency: 'USD', tickSize: null, valueModel: 'FX_CONVERSION_REQUIRED', valuePerPoint: null, quantityLabel: 'base-currency units', tradingHours: 'FX_WEEKDAY', notes: 'Pip value depends on position size and account currency.' },
  { id: 'FX:GBPUSD', type: 'FOREX', symbol: 'GBPUSD', name: 'British Pound / US Dollar', venue: 'OTC FX', provider: 'CSV', providerSymbol: null, quoteCurrency: 'USD', tickSize: null, valueModel: 'FX_CONVERSION_REQUIRED', valuePerPoint: null, quantityLabel: 'base-currency units', tradingHours: 'FX_WEEKDAY', notes: 'Pip value depends on position size and account currency.' },

  { id: 'NASDAQ:AAPL', type: 'STOCK', symbol: 'AAPL', name: 'Apple', venue: 'NASDAQ', provider: 'CSV', providerSymbol: null, quoteCurrency: 'USD', tickSize: null, valueModel: 'CURRENCY_PER_SHARE', valuePerPoint: 1, quantityLabel: 'shares', tradingHours: 'US_EQUITY_SESSION', notes: 'Cash equity reference; corporate actions and exchange sessions matter.' },
  { id: 'NASDAQ:NVDA', type: 'STOCK', symbol: 'NVDA', name: 'NVIDIA', venue: 'NASDAQ', provider: 'CSV', providerSymbol: null, quoteCurrency: 'USD', tickSize: null, valueModel: 'CURRENCY_PER_SHARE', valuePerPoint: 1, quantityLabel: 'shares', tradingHours: 'US_EQUITY_SESSION', notes: 'Cash equity reference; corporate actions and exchange sessions matter.' },
];

export function getInstrument(id: string): InstrumentDefinition | undefined {
  return INSTRUMENTS.find((instrument) => instrument.id === id);
}

export function getInstrumentsByType(type: InstrumentType): InstrumentDefinition[] {
  return INSTRUMENTS.filter((instrument) => instrument.type === type);
}
