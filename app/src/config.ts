/** Where the app sends new records: the "/exec" address of the Google script. See google/README.md. */
export const SUBMIT_URL: string = import.meta.env.VITE_SUBMIT_URL ?? ''

export const REPO_URL = 'https://github.com/Kenaa/Trees-of-Maldives'

export const MAX_PHOTOS = 5

/** Malé, Villimalé, Hulhulé and Hulhumalé. */
export const CITY_BOUNDS: [number, number, number, number] = [73.44, 4.13, 73.6, 4.28]
/** The island of Malé, which the map opens on. */
export const MALE_BOUNDS: [number, number, number, number] = [73.4995, 4.1675, 73.5185, 4.1815]
export const MALE_CENTRE = { lat: 4.1755, lng: 73.5093 }

export const asset = (path: string) => import.meta.env.BASE_URL + path.replace(/^\//, '')
