// ---------------------------------------------------------------------------
// MeteoOverlay — NASA GIBS satellite imagery overlay on the globe
// ---------------------------------------------------------------------------
// Renders a SECOND TilesRenderer on top of the main OpenTopoMap globe.
// Only ONE layer active at a time (no stacking — GPU safe).
// Lazy mounted — component doesn't exist when layer is off.
// ---------------------------------------------------------------------------

import { useMemo } from 'react'
import {
  TilesRenderer,
  TilesPlugin,
} from '3d-tiles-renderer/r3f'
import { XYZTilesPlugin, TilesFadePlugin } from '3d-tiles-renderer/plugins'

// ---------------------------------------------------------------------------
// NASA GIBS layer definitions
// ---------------------------------------------------------------------------

export interface GIBSLayer {
  id: string
  label: string
  icon: string
  tileMatrixSet: string
  maxZoom: number
  ext: 'png' | 'jpg'
  description: string
}

// Format today's date for GIBS (use yesterday to ensure data is available)
function gibsDate(): string {
  const d = new Date()
  d.setDate(d.getDate() - 1) // yesterday — today's data may not be processed yet
  return d.toISOString().slice(0, 10)
}

export const GIBS_LAYERS: Record<string, GIBSLayer> = {
  trueColor: {
    id: 'MODIS_Terra_CorrectedReflectance_TrueColor',
    label: 'Сателитна снимка',
    icon: '🛰️',
    tileMatrixSet: 'GoogleMapsCompatible_Level9',
    maxZoom: 9,
    ext: 'jpg',
    description: 'Как изглежда Земята днес от космоса (MODIS Terra)',
  },
  clouds: {
    id: 'MODIS_Terra_Cloud_Fraction_Day',
    label: 'Облачност',
    icon: '☁️',
    tileMatrixSet: 'GoogleMapsCompatible_Level6',
    maxZoom: 6,
    ext: 'png',
    description: 'Процент облачна покривка — синьо = ясно, бяло = облачно',
  },
  sstSea: {
    id: 'MODIS_Aqua_L3_SST_Thermal_4km_Day_Daily',
    label: 'Температура (море)',
    icon: '🌊',
    tileMatrixSet: 'GoogleMapsCompatible_Level6',
    maxZoom: 6,
    ext: 'png',
    description: 'Повърхностна температура на океана — червено = топло, синьо = студено',
  },
  sstLand: {
    id: 'MODIS_Terra_Land_Surface_Temp_Day',
    label: 'Температура (суша)',
    icon: '🌡️',
    tileMatrixSet: 'GoogleMapsCompatible_Level6',
    maxZoom: 6,
    ext: 'png',
    description: 'Температура на земната повърхност — жълто/червено = горещо',
  },
  snow: {
    id: 'MODIS_Terra_NDSI_Snow_Cover',
    label: 'Снежна покривка',
    icon: '❄️',
    tileMatrixSet: 'GoogleMapsCompatible_Level8',
    maxZoom: 8,
    ext: 'png',
    description: 'Къде има сняг — бяло = сняг, тъмно = без',
  },
  precipitation: {
    id: 'GMI_Precipitation_Rate_Asc',
    label: 'Валежи',
    icon: '🌧️',
    tileMatrixSet: 'GoogleMapsCompatible_Level6',
    maxZoom: 6,
    ext: 'png',
    description: 'Интензивност на валежите — зелено/жълто/червено',
  },
  aerosol: {
    id: 'MODIS_Terra_Aerosol',
    label: 'Аерозоли',
    icon: '💨',
    tileMatrixSet: 'GoogleMapsCompatible_Level6',
    maxZoom: 6,
    ext: 'png',
    description: 'Замърсяване на въздуха — прах, дим, вулканични частици',
  },
  vegetation: {
    id: 'MODIS_Terra_NDVI_8Day',
    label: 'Растителност',
    icon: '🌿',
    tileMatrixSet: 'GoogleMapsCompatible_Level9',
    maxZoom: 9,
    ext: 'png',
    description: 'Индекс на растителност (NDVI) — зелено = гъста растителност',
  },
  fires: {
    id: 'MODIS_Terra_Thermal_Anomalies_All',
    label: 'Пожари',
    icon: '🔥',
    tileMatrixSet: 'GoogleMapsCompatible_Level8',
    maxZoom: 8,
    ext: 'png',
    description: 'Термични аномалии — активни пожари и горещи точки',
  },
  seaIce: {
    id: 'MODIS_Terra_Sea_Ice',
    label: 'Морски лед',
    icon: '🧊',
    tileMatrixSet: 'GoogleMapsCompatible_Level6',
    maxZoom: 6,
    ext: 'png',
    description: 'Разпространение на морския лед в Арктика и Антарктика',
  },
}

// ---------------------------------------------------------------------------
// Component — renders ONE GIBS tile layer as overlay
// ---------------------------------------------------------------------------

interface MeteoOverlayProps {
  layerKey: string
}

export function MeteoOverlay({ layerKey }: MeteoOverlayProps) {
  const layer = GIBS_LAYERS[layerKey]
  if (!layer) return null

  const date = useMemo(() => gibsDate(), [])

  // GIBS URL: /gibs-tiles/{layer}/default/{date}/{tms}/{z}/{y}/{x}.{ext}
  // Note: GIBS uses {z}/{y}/{x} (row/col), our proxy rewrites /gibs-tiles → /wmts/epsg3857/best
  const tileUrl = `/gibs-tiles/${layer.id}/default/${date}/${layer.tileMatrixSet}/{z}/{y}/{x}.${layer.ext}`

  return (
    <TilesRenderer errorTarget={12}>
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <TilesPlugin plugin={XYZTilesPlugin} args={{ url: tileUrl, shape: 'ellipsoid', useRecommendedSettings: true } as any} />
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <TilesPlugin plugin={TilesFadePlugin} args={{ fadeDuration: 500 } as any} />
    </TilesRenderer>
  )
}
