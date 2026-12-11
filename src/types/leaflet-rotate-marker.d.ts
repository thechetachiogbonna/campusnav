import "leaflet";

declare module "leaflet" {
  interface MarkerOptions {
    /** Icon rotation in radians (leaflet-rotate). */
    rotation?: number;
    /** Add the map bearing to the icon rotation (leaflet-rotate). */
    rotateWithView?: boolean;
    keepUpright?: boolean;
  }
}
