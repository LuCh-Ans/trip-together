type Coordinates = [number, number];
export interface MapEntity { readonly __entity?: never }
export interface YandexMap extends MapEntity {
 addChild(child: MapEntity): void;
 removeChild(child: MapEntity): void;
 destroy(): void;
 setLocation(location: {center?: Coordinates; zoom?: number; duration?: number}): void;
 readonly zoom: number;
}
interface YandexAPI {
 ready: Promise<void>;
 YMap: new (element: HTMLElement, props: {location: {center: Coordinates; zoom: number}; theme: 'light'}) => YandexMap;
 YMapDefaultSchemeLayer: new () => MapEntity;
 YMapDefaultFeaturesLayer: new () => MapEntity;
 YMapMarker: new (props: {coordinates: Coordinates; zIndex?: number}, element: HTMLElement) => MapEntity;
 YMapListener: new (props: {layer: string; onClick: (object: {type: string} | undefined, event: {coordinates: Coordinates}) => void}) => MapEntity;
}
declare global { interface Window { ymaps3?: YandexAPI } }
let loading: Promise<YandexAPI> | undefined;
export function loadYandex(): Promise<YandexAPI> {
 if (loading) return loading;
 loading = new Promise<YandexAPI>((resolve, reject) => {
  const key = import.meta.env.VITE_YANDEX_MAPS_API_KEY;
  if (!key) { reject(new Error('Yandex API key is missing')); return; }
  const script = document.createElement('script');
  const timeout = window.setTimeout(() => reject(new Error('Yandex API timeout')), 20000);
  script.src = `https://api-maps.yandex.ru/v3/?apikey=${encodeURIComponent(key)}&lang=ru_RU`;
  script.async = true;
  script.onerror = () => { clearTimeout(timeout); reject(new Error('Yandex API load failed')); };
  script.onload = async () => {
   try {
    if (!window.ymaps3) throw new Error('Yandex API unavailable');
    await window.ymaps3.ready;
    clearTimeout(timeout);
    resolve(window.ymaps3);
   } catch (error) { clearTimeout(timeout); reject(error); }
  };
  document.head.append(script);
 });
 return loading;
}
