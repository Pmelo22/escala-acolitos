import { neon, types } from '@neondatabase/serverless'

// Return timestamp columns as raw strings — prevents the driver from
// converting them to JS Date objects (which would apply a UTC offset).
// OID 1114 = TIMESTAMP WITHOUT TIME ZONE  |  OID 1184 = TIMESTAMPTZ
types.setTypeParser(1114, (val: string) => val)
types.setTypeParser(1184, (val: string) => val)

export function getClient() {
  return neon(process.env.DATABASE_URL!)
}
