import {raceAircraftCatalog,getRaceAircraft,mc72Aircraft,retiredM67} from '../race/RaceAircraft.ts';
import { FlightConfig, M5FlightConfig } from './FlightConfig.ts';
import type { AircraftId, FlightTuning } from './FlightConfig.ts';
export interface AircraftDefinition {
  id: AircraftId; name: string; number: string; subtitle: string; description: string;
  modelFile: string; span: number; length: number; color: number;
  engineFocus: readonly [number, number, number]; propellerRadius: number; propellerDirection: number;
  cockpitEye:readonly[number,number,number]; tuning: Readonly<FlightTuning>;
}
export const aircraftCatalog: readonly AircraftDefinition[] = [
  { id:'redwing', name:'红翼一号', number:'01', subtitle:'迅捷 · 灵活 · 特技飞行',
    description:'朱红单翼飞行艇。响应敏捷，适合高速掠海与翻滚机动。',
    modelFile:'aircraft.glb', span:12, length:8.5, color:0xb93424,
    engineFocus:[0,2.18,-1.1], propellerRadius:.98, propellerDirection:1, cockpitEye:[0,.86,1.17], tuning:FlightConfig },
  { id:'m5', name:'马基 M.5 飞行艇', number:'02', subtitle:'双翼 · 平缓 · 慢速观光',
    description:'木质艇身、蒙布双翼与后置推进桨。低速转弯时配合方向舵，保持机头跟随航迹。',
    modelFile:'m5.glb', span:11.9, length:8.87, color:0x4b5140,
    engineFocus:[0,1.45,.05], propellerRadius:.93, propellerDirection:-1, cockpitEye:[0,1.15,-1.35], tuning:M5FlightConfig },
  mc72Aircraft,
];
export function isAircraftId(value: unknown): value is AircraftId { return aircraftCatalog.some(plane=>plane.id===value); }
export function getAircraft(id: AircraftId): AircraftDefinition { return [...aircraftCatalog,...raceAircraftCatalog,retiredM67].find(aircraft=>aircraft.id===id)!; }
export function cruiseKmh(aircraft: AircraftDefinition) { return Math.round(aircraft.tuning.cruiseSpeed*3.6/10)*10; }
export function resolveAircraftId(search: string, saved: unknown): AircraftId {
  const raw=new URLSearchParams(search).get('aircraft');const query=raw==='albatross'?'mc72':raw;const stored=saved==='albatross'?'mc72':saved;
  return isAircraftId(query)?query:isAircraftId(stored)?stored:'redwing';
}
const selectionKey='adriatic-eagle.aircraft';
export function selectedAircraftId(): AircraftId {
  const raceQuery=new URLSearchParams(location.search);if(raceQuery.get('race')==='1')return getRaceAircraft(raceQuery.get('aircraft')).id;
  let saved: string|null=null;
  try { saved=sessionStorage.getItem(selectionKey); } catch { /* Storage can be denied in private browsing. */ }
  return resolveAircraftId(location.search,saved);
}
export function saveAircraftSelection(id: AircraftId) { if(!isAircraftId(id))return;try { sessionStorage.setItem(selectionKey,id); } catch { /* The URL also carries the selection. */ } }
