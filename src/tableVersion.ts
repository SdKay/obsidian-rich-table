/**
 * The highest block-format version this build reads. A block written with a
 * higher one is refused with a banner, never half-parsed.
 *
 * The format is version 2, for a single table and a multi-sheet workbook alike. 3 is only read: earlier builds wrote
 * a workbook as 3, and those notes must still open. A workbook is written back as 2.
 */
export const CURRENT_TABLE_VERSION = 3;
