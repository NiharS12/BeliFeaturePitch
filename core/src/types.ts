export type Bucket = 'loved' | 'okay' | 'not-for-me';

export type PlaceSource = 'sample' | 'osm' | 'beli';

export interface Place {
    /** Stable id from the source (sample slug, OSM type+id, or a Beli place id in production). */
    id: string;
    name: string;
    /** Neighborhood / city line shown under the name. */
    area: string;
    source: PlaceSource;
}

export interface Entry {
    id: string;
    place: Place;
    /** The user's take, without the restaurant name. */
    note: string;
    bucket: Bucket;
    createdAt: number;
    /** Photos are never persisted by the demo; we only remember that one was attached. */
    hasPhoto: boolean;
}

export interface Draft {
    note: string;
    query: string;
    photo: string | null;
}

export type Stage =
    | { kind: 'idle' }
    | { kind: 'resolving'; draft: Draft }
    | { kind: 'choosing'; draft: Draft; places: Place[] }
    | { kind: 'confirming'; draft: Draft; place: Place }
    | { kind: 'bucketing'; draft: Draft; place: Place }
    | { kind: 'comparing'; entry: Entry; lo: number; hi: number; mid: number; asked: number };

export interface FlowState {
    stage: Stage;
    /** Entries in ranked order: all "loved", then "okay", then "not for me", best first within each. */
    log: Entry[];
    /** Last time the stage changed (ms). Used to expire half-finished conversations. */
    updatedAt: number;
}

export type FlowEvent =
    | { type: 'message'; text: string; photo?: string | null }
    | { type: 'placesFound'; places: Place[] }
    | { type: 'placesFailed' }
    | { type: 'choosePlace'; index: number }
    | { type: 'noneOfThese' }
    | { type: 'confirm' }
    | { type: 'discard' }
    | { type: 'bucket'; bucket: Bucket }
    | { type: 'compare'; newIsBetter: boolean }
    | { type: 'cancel' }
    | { type: 'unknown'; text: string };

export type Effect = { type: 'resolvePlaces'; query: string };

export interface StepResult {
    state: FlowState;
    /** Statements to show or send, in order. The channel adds its own prompt for the next step. */
    replies: string[];
    effect?: Effect;
}

export type Channel = 'web' | 'sms';
