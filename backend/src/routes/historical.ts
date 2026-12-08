import fs from 'node:fs';
import path from 'node:path';
import { Router, Request, Response } from 'express';
import HistoricalPollutionAssessment from '../models/HistoricalPollutionAssessment';

const router = Router();

router.get('/historical-assessments/map', (_req: Request, res: Response) => {
  try {
    const geoJsonPath = path.resolve(
      process.cwd(),
      'data/eea-marine-litter/eea_v_3035_100_k_marine-litter_p_2010-2021_v01_r00/historical-assessments.geojson'
    );
    if (!fs.existsSync(geoJsonPath)) {
      return res.status(404).json({ error: 'Prepared EEA historical assessment data is unavailable' });
    }

    const geoJson = JSON.parse(fs.readFileSync(geoJsonPath, 'utf8')) as {
      type: 'FeatureCollection';
      features: unknown[];
    };
    const requestedLimit = Number.parseInt(String(_req.query.limit || '500'), 10);
    const limit = Math.min(Math.max(Number.isFinite(requestedLimit) ? requestedLimit : 500, 1), 500);
    const assessmentClass = typeof _req.query.assessmentClass === 'string'
      ? _req.query.assessmentClass.trim()
      : '';
    const latitude = Number(_req.query.latitude);
    const longitude = Number(_req.query.longitude);
    const radiusMeters = Math.min(Math.max(Number(_req.query.radiusMeters) || 25_000, 1_000), 100_000);

    let filteredFeatures = assessmentClass
      ? geoJson.features.filter((feature) => {
          const candidate = feature as { properties?: { assessmentClass?: unknown } };
          return candidate.properties?.assessmentClass === assessmentClass;
        })
      : geoJson.features;

    if (Number.isFinite(latitude) && Number.isFinite(longitude) &&
        latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180) {
      const latitudeDegrees = radiusMeters / 111_320;
      const longitudeDegrees = radiusMeters / (111_320 * Math.max(Math.cos(latitude * Math.PI / 180), 0.01));
      filteredFeatures = filteredFeatures.filter((feature) => {
        const candidate = feature as {
          geometry?: { coordinates?: number[][][][] };
        };
        const polygons = candidate.geometry?.coordinates || [];
        return polygons.some((polygon) =>
          polygon.some((ring) =>
            ring.some(([ringLongitude, ringLatitude]) =>
              ringLongitude >= longitude - longitudeDegrees &&
              ringLongitude <= longitude + longitudeDegrees &&
              ringLatitude >= latitude - latitudeDegrees &&
              ringLatitude <= latitude + latitudeDegrees
            )
          )
        );
      });
    }

    return res.json({
      type: 'FeatureCollection',
      source: 'European Environment Agency',
      dataset: 'Assessment of marine litter in all four regional seas, 2010-2021',
      dataType: 'Historical / External Assessment Areas',
      features: filteredFeatures.slice(0, limit)
    });
  } catch (error) {
    console.error('Historical assessment map error:', error);
    return res.status(500).json({ error: 'Unable to load historical assessment map data' });
  }
});

router.get('/historical-assessments', async (req: Request, res: Response) => {
  try {
    const query: Record<string, unknown> = {};
    if (typeof req.query.assessmentClass === 'string' && req.query.assessmentClass.trim()) {
      query.assessmentClass = req.query.assessmentClass.trim();
    }
    const requestedLimit = Number.parseInt(String(req.query.limit || '100'), 10);
    const limit = Math.min(Math.max(Number.isFinite(requestedLimit) ? requestedLimit : 100, 1), 500);
    const assessments = await HistoricalPollutionAssessment.find(query)
      .select('-_id -sourceChecksum -geometry.coordinates')
      .sort({ assessmentClass: 1, originalObjectId: 1 })
      .limit(limit);

    return res.json({
      source: 'European Environment Agency',
      dataset: 'Assessment of marine litter in all four regional seas, 2010-2021',
      dataType: 'Historical / External Assessment Areas',
      records: assessments
    });
  } catch (error) {
    console.error('Historical assessment error:', error);
    return res.status(500).json({ error: 'Unable to load historical assessment data' });
  }
});

export default router;
