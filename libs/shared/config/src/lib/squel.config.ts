import { QueryBuilderOptions } from 'squel';
import { escape } from 'sqlstring';

const squelNameQuoting: QueryBuilderOptions = {
  autoQuoteTableNames: true,
  autoQuoteFieldNames: true,
  autoQuoteAliasNames: true,
};

/**
 * Options of every squel builder writing MySQL. Bind values as squel parameters (`where('`x` = ?', value)`),
 * never interpolate them into the condition string: squel reads every `?` in it as a placeholder.
 */
export const squelConfig: QueryBuilderOptions = {
  ...squelNameQuoting,
  // squel's own `replaceSingleQuotes` leaves backslashes alone, so a value ending in `\` would escape the closing quote.
  stringFormatter: (value: string): string => escape(value),
};

/** Options of the squel builders querying the bundled SQLite database, where a backslash is a plain character. */
export const sqliteSquelConfig: QueryBuilderOptions = {
  ...squelNameQuoting,
  stringFormatter: (value: string): string => `'${value.replace(/'/g, "''")}'`,
};
