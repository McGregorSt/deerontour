import { Language } from '../i18n/translations'

export interface IPostParagraph {
  paragraphLead: string
  paragraphText: string[]
}

export interface IPostTranslation {
  title: string
  subtitle: string
  textLead: string
  textParagraphs: IPostParagraph[]
  countryLabel?: string
  metadata?: { label: string; value: string }[]
  pullQuotes?: string[]
  hero?: {
    backgroundImage: string
    readingTime: string
  }
}

export interface IMapData {
  x: number | string
  y: number | string
}

export type RouteTransport = 'car' | 'plane' | 'train' | 'ferry' | 'walk' | 'walking'
export type RouteStopType = 'start' | 'city' | 'national_park' | 'attraction' | 'finish'

export interface IPostRouteStop {
  id: string
  order: number
  name: string
  country: string
  type: RouteStopType
  coordinates?: {
    lng: number
    lat: number
  } | null
  geocodedName?: string
}

export interface IPostRouteLeg {
  from: string
  to: string
  transport: RouteTransport
  geometry?: {
    type: 'LineString'
    coordinates: [number, number][]
  } | null
  routingStatus?: 'success' | 'error' | 'not_applicable'
  routingError?: {
    code: string
    message: string
  } | null
  distance?: number
}

export interface IPostRoute {
  enabled: boolean
  title?: string
  stops: IPostRouteStop[]
  legs: IPostRouteLeg[]
}

export interface IPost {
  // W Postgresie używamy 'id' zamiast '_id'
  id: string; 
  
  title: string;
  subtitle: string;
  country: string;
  countryLabel?: string;
  continent: string;
  mapData?: IMapData | null;
  routeData?: IPostRoute | null;
  
  // Sequelize zwraca daty jako obiekty Date
  tourStart: Date; 
  tourEnd: Date;
  
  imageUrl: string;
  textLead: string;
  
  // Tablica stringów (typ TEXT[] w Postgresie)
  textParagraphs: IPostParagraph[];
  language?: Language;
  translations?: Partial<Record<Language, IPostTranslation>>;
  
  // Tablica źródeł obrazków otrzymana z backendu
  postGallery?: { src: string }[][]; // Może być tablicą obiektów lub tablicą tablic stringów
  
  // Obiekt JSONB - zdefiniowałem go bardziej precyzyjnie, 
  // ale zachowałem elastyczność [key: string]: any
  creator: {
    id: string;
    role: string;
    [key: string]: any;
  };
  
  author: string;
  
  // Timestamps generowane automatycznie przez Sequelize
  createdAt: Date;
  updatedAt: Date;
  
  // Opcjonalne pole, które dodaliśmy
  modifiedAt?: string | null;

  metadata?: { label: string; value: string }[];
  pullQuotes?: string[];
  hero?: {
    backgroundImage: string;
    readingTime: string;
  };
}

export interface IPostCardData {
  id: string
  title: string
  subtitle?: string
  country: string
  countryLabel?: string
  imageUrl: string
  postGallery?: IPost['postGallery']
  textLead?: string
  author: string
  createdAt: Date | string
  language?: Language
}

export type IPostApiTranslation = IPostTranslation & { language: Language }

export type IPostApiPayload = Omit<Partial<IPost>, 'translations'> &
  Pick<IPost, 'country' | 'continent'> & {
    translations?: Partial<Record<Language, IPostTranslation>> | IPostApiTranslation[]
    route_data?: IPostRoute | null
  }