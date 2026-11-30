export type Kind = 'movie' | 'series' | 'special' | 'short'

export interface Title {
  id: string
  title: string
  year: number
  kind: Kind
  universe: string
  prereqs: string[]
  note?: string
  upcoming?: boolean
}

export interface Universe {
  id: string
  name: string
  short: string
  color: string
  /** Color del texto sobre `color`. */
  text: string
}

export type Status = 'seen' | 'upcoming' | 'ready' | 'blocked'

export interface ZoneLabel {
  text: string
  color: string
  x: number
  y: number
}

export interface Zone {
  x: number
  y: number
  width: number
  height: number
  count: number
  labels: ZoneLabel[]
}
