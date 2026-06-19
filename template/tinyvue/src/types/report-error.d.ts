export interface ErrorReportExtra extends Record<string, unknown> {
  type?: string
  url?: string
  component?: string
  info?: string
  filename?: string
  lineno?: number
  colno?: number
}

export type ErrorReporterFn = (
  err: unknown,
  extra?: ErrorReportExtra,
) => void

declare module 'vue' {
  interface ComponentCustomProperties {
    $reportError: ErrorReporterFn
  }
}

export {}
