import type { Temporal as TemporalImpl } from 'temporal-polyfill';

declare global {
  // eslint-disable-next-line no-var
  var Temporal: typeof TemporalImpl;
  namespace Temporal {
    export type PlainDate = TemporalImpl.PlainDate;
    export type PlainTime = TemporalImpl.PlainTime;
    export type PlainDateTime = TemporalImpl.PlainDateTime;
    export type PlainYearMonth = TemporalImpl.PlainYearMonth;
    export type PlainMonthDay = TemporalImpl.PlainMonthDay;
    export type Instant = TemporalImpl.Instant;
    export type ZonedDateTime = TemporalImpl.ZonedDateTime;
    export type Duration = TemporalImpl.Duration;
  }
}

export {};
