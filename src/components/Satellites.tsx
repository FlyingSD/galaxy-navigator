import { useRef, useCallback } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useGLTF, Clone, Billboard, Text } from '@react-three/drei';
import * as THREE from 'three';

import { PLANETS, auToVisual, orbitSpeedFromPeriod } from '../data/planets';
import { useAppStore } from '../stores/useAppStore';
import { getSimTime } from '../core/simTime';

// Configure Draco loader for compressed models
useGLTF.setDecoderPath('/draco/');

// ── Spacecraft data ──
// Scales calculated from GLB bounding boxes → ~0.13 scene units each (≈1/4 Moon)
// parentBody: planet name or 'Sun'
// orbitRadius: scene units from parent center
// orbitSpeed: radians per second

export interface SpacecraftData {
  model: string;
  nameBg: string;
  parentBody: string;
  orbitRadius: number;
  orbitSpeed: number;
  orbitTilt: number;
  scale: number;
  info: string;
}

export const SPACECRAFT: SpacecraftData[] = [
  // ── Earth orbiters (19) ──
  { model: '/models/iss.glb',                              nameBg: 'МКС',                    parentBody: 'Earth',   orbitRadius: 1.6,  orbitSpeed: 0.30,  orbitTilt: 0.40,  scale: 0.0012, info: 'Международна космическа станция — 408 км орбита' },
  { model: '/models/jwst.glb',                             nameBg: 'Джеймс Уеб',             parentBody: 'Earth',   orbitRadius: 2.8,  orbitSpeed: 0.08,  orbitTilt: -0.20, scale: 0.006,  info: 'Космически телескоп — наблюдава Вселената в инфрачервен спектър' },
  { model: '/models/spacecraft/hubble.glb',                nameBg: 'Хъбъл',                  parentBody: 'Earth',   orbitRadius: 1.8,  orbitSpeed: 0.25,  orbitTilt: 0.50,  scale: 0.00025, info: 'Космически телескоп — 547 км орбита, 34+ години наблюдения' },
  { model: '/models/spacecraft/chandra.glb',               nameBg: 'Чандра',                  parentBody: 'Earth',   orbitRadius: 3.2,  orbitSpeed: 0.06,  orbitTilt: 0.35,  scale: 0.003,  info: 'Рентгенова обсерватория — наблюдава черни дупки и свръхнови' },
  { model: '/models/spacecraft/fermi.glb',                 nameBg: 'Ферми',                   parentBody: 'Earth',   orbitRadius: 2.0,  orbitSpeed: 0.22,  orbitTilt: -0.15, scale: 0.003,  info: 'Гама-лъчев телескоп — картографира най-енергийните явления' },
  { model: '/models/spacecraft/tess.glb',                  nameBg: 'ТЕСС',                   parentBody: 'Earth',   orbitRadius: 2.5,  orbitSpeed: 0.12,  orbitTilt: 0.28,  scale: 0.003,  info: 'Лов на екзопланети — над 400 потвърдени открития' },
  { model: '/models/spacecraft/swift.glb',                 nameBg: 'Суифт',                   parentBody: 'Earth',   orbitRadius: 1.9,  orbitSpeed: 0.28,  orbitTilt: -0.32, scale: 0.002,  info: 'Наблюдава гама-лъчеви изблици в реално време' },
  { model: '/models/spacecraft/van-allen-probes.glb',      nameBg: 'Ван Алън',                parentBody: 'Earth',   orbitRadius: 2.2,  orbitSpeed: 0.18,  orbitTilt: 0.10,  scale: 0.002,  info: 'Изследва радиационните пояси на Земята' },
  { model: '/models/spacecraft/ibex.glb',                  nameBg: 'ИБЕКС',                   parentBody: 'Earth',   orbitRadius: 3.0,  orbitSpeed: 0.07,  orbitTilt: -0.45, scale: 0.002,  info: 'Картографира границата на хелиосферата' },
  { model: '/models/spacecraft/roman.glb',                 nameBg: 'Нанси Грейс Роман',       parentBody: 'Earth',   orbitRadius: 2.6,  orbitSpeed: 0.10,  orbitTilt: 0.18,  scale: 0.004,  info: 'Широкоъгълен инфрачервен телескоп — ще изследва тъмната енергия' },
  { model: '/models/spacecraft/gamma-ray-observatory.glb', nameBg: 'ГРО Комптън',             parentBody: 'Earth',   orbitRadius: 2.1,  orbitSpeed: 0.20,  orbitTilt: 0.42,  scale: 0.003,  info: 'Гама-лъчева обсерватория — работи 1991–2000' },
  { model: '/models/spacecraft/explorer-jupiter-c.glb',    nameBg: 'Експлорър 1',             parentBody: 'Earth',   orbitRadius: 1.5,  orbitSpeed: 0.35,  orbitTilt: -0.38, scale: 0.002,  info: 'Първият американски сателит — откри радиационните пояси (1958)' },
  { model: '/models/spacecraft/mir.glb',                   nameBg: 'Мир',                     parentBody: 'Earth',   orbitRadius: 1.7,  orbitSpeed: 0.27,  orbitTilt: 0.45,  scale: 0.003,  info: 'Съветска/руска космическа станция — 15 години в орбита' },
  { model: '/models/spacecraft/skylab.glb',                nameBg: 'Скайлаб',                 parentBody: 'Earth',   orbitRadius: 1.4,  orbitSpeed: 0.32,  orbitTilt: -0.25, scale: 0.003,  info: 'Първата американска космическа станция (1973–1979)' },
  { model: '/models/spacecraft/space-shuttle.glb',         nameBg: 'Спейс Шатъл',             parentBody: 'Earth',   orbitRadius: 1.3,  orbitSpeed: 0.33,  orbitTilt: 0.22,  scale: 0.003,  info: 'Многократен космически кораб — 135 мисии (1981–2011)' },
  { model: '/models/spacecraft/gemini.glb',                nameBg: 'Джемини',                 parentBody: 'Earth',   orbitRadius: 1.2,  orbitSpeed: 0.36,  orbitTilt: -0.18, scale: 0.002,  info: 'Програма Джемини — подготовка за Аполо (1965–1966)' },
  { model: '/models/spacecraft/freedom-7.glb',             nameBg: 'Фрийдъм 7',              parentBody: 'Earth',   orbitRadius: 1.1,  orbitSpeed: 0.38,  orbitTilt: 0.30,  scale: 0.002,  info: 'Първият американски пилотиран полет — Алан Шепърд (1961)' },
  { model: '/models/spacecraft/friendship-7.glb',          nameBg: 'Френдшип 7',             parentBody: 'Earth',   orbitRadius: 1.3,  orbitSpeed: 0.34,  orbitTilt: -0.42, scale: 0.002,  info: 'Първият американски орбитален полет — Джон Глен (1962)' },
  { model: '/models/spacecraft/saturn-v.glb',              nameBg: 'Сатурн V',               parentBody: 'Earth',   orbitRadius: 1.0,  orbitSpeed: 0.40,  orbitTilt: 0.15,  scale: 0.005,  info: 'Най-мощната ракета — изстреля Аполо към Луната' },

  // ── Moon missions (3) — orbit Earth at lunar distance ──
  { model: '/models/spacecraft/apollo-lunar-module.glb',   nameBg: 'Аполо ЛМ',               parentBody: 'Earth',   orbitRadius: 4.0,  orbitSpeed: 0.05,  orbitTilt: 0.08,  scale: 0.002,  info: 'Лунен модул — кацнал на Луната 6 пъти (1969–1972)' },
  { model: '/models/spacecraft/lro.glb',                   nameBg: 'LRO',                     parentBody: 'Earth',   orbitRadius: 4.2,  orbitSpeed: 0.04,  orbitTilt: -0.12, scale: 0.002,  info: 'Lunar Reconnaissance Orbiter — картографира Луната от 2009' },
  { model: '/models/spacecraft/ladee.glb',                 nameBg: 'ЛАДИЙ',                   parentBody: 'Earth',   orbitRadius: 3.8,  orbitSpeed: 0.06,  orbitTilt: 0.20,  scale: 0.002,  info: 'Изследва лунната атмосфера и прах (2013–2014)' },
  { model: '/models/spacecraft/clementine.glb',            nameBg: 'Клементина',              parentBody: 'Earth',   orbitRadius: 4.5,  orbitSpeed: 0.03,  orbitTilt: -0.05, scale: 0.002,  info: 'Лунен орбитер — откри вода на полюсите (1994)' },

  // ── Sun orbiters (10) ──
  { model: '/models/spacecraft/parker-solar-probe.glb',    nameBg: 'Паркър',                  parentBody: 'Sun',     orbitRadius: auToVisual(0.06), orbitSpeed: 0.50,  orbitTilt: 0.06,  scale: 0.02,  info: 'Най-близо до Слънцето — 6.2 млн км' },
  { model: '/models/spacecraft/soho.glb',                  nameBg: 'СОХО',                    parentBody: 'Sun',     orbitRadius: auToVisual(0.99), orbitSpeed: 0.10,  orbitTilt: 0.02,  scale: 0.003, info: 'Слънчева обсерватория в точка L1 — 29+ години' },
  { model: '/models/spacecraft/sdo.glb',                   nameBg: 'SDO',                     parentBody: 'Sun',     orbitRadius: auToVisual(0.10), orbitSpeed: 0.40,  orbitTilt: -0.04, scale: 0.003, info: 'Solar Dynamics Observatory — наблюдава Слънцето в реално време' },
  { model: '/models/spacecraft/stereo.glb',                nameBg: 'СТЕРЕО',                  parentBody: 'Sun',     orbitRadius: auToVisual(1.00), orbitSpeed: 0.09,  orbitTilt: 0.03,  scale: 0.002, info: 'Стереоскопично наблюдение на Слънцето от две точки' },
  { model: '/models/spacecraft/ace.glb',                   nameBg: 'ACE',                     parentBody: 'Sun',     orbitRadius: auToVisual(0.98), orbitSpeed: 0.11,  orbitTilt: -0.01, scale: 0.002, info: 'Advanced Composition Explorer — слънчев вятър в точка L1' },
  { model: '/models/spacecraft/wind.glb',                  nameBg: 'Уинд',                    parentBody: 'Sun',     orbitRadius: auToVisual(0.97), orbitSpeed: 0.12,  orbitTilt: 0.05,  scale: 0.002, info: 'Изследва слънчевия вятър от 1994 г.' },
  { model: '/models/spacecraft/dscovr.glb',                nameBg: 'ДСКОВР',                  parentBody: 'Sun',     orbitRadius: auToVisual(0.99), orbitSpeed: 0.10,  orbitTilt: -0.02, scale: 0.002, info: 'Deep Space Climate Observatory — точка L1' },
  { model: '/models/spacecraft/ulysses.glb',               nameBg: 'Юлисис',                  parentBody: 'Sun',     orbitRadius: auToVisual(2.00), orbitSpeed: 0.06,  orbitTilt: 1.30,  scale: 0.002, info: 'Изследва полюсите на Слънцето — уникална наклонена орбита' },
  { model: '/models/spacecraft/kepler.glb',                nameBg: 'Кеплер',                  parentBody: 'Sun',     orbitRadius: auToVisual(1.01), orbitSpeed: 0.10,  orbitTilt: 0.01,  scale: 0.003, info: 'Откри над 2600 екзопланети (2009–2018)' },
  { model: '/models/spacecraft/spitzer.glb',               nameBg: 'Спицър',                  parentBody: 'Sun',     orbitRadius: auToVisual(1.02), orbitSpeed: 0.09,  orbitTilt: -0.03, scale: 0.003, info: 'Инфрачервен телескоп — разкри скрити мъглявини (2003–2020)' },

  // ── Mars missions (9) ──
  { model: '/models/spacecraft/perseverance.glb',          nameBg: 'Пърсивиърънс',            parentBody: 'Mars',    orbitRadius: 2.0,  orbitSpeed: 0.15,  orbitTilt: 0.10,  scale: 0.003, info: 'Марсоход в кратера Jezero — търси следи от древен живот' },
  { model: '/models/spacecraft/ingenuity.glb',             nameBg: 'Инджинюити',              parentBody: 'Mars',    orbitRadius: 2.2,  orbitSpeed: 0.14,  orbitTilt: -0.08, scale: 0.001, info: 'Първият хеликоптер на друга планета — 72 полета' },
  { model: '/models/spacecraft/insight.glb',               nameBg: 'ИнСайт',                  parentBody: 'Mars',    orbitRadius: 2.4,  orbitSpeed: 0.12,  orbitTilt: 0.15,  scale: 0.002, info: 'Сеизмометър на Марс — 1300+ марсотресения' },
  { model: '/models/spacecraft/opportunity.glb',           nameBg: 'Опортюнити',              parentBody: 'Mars',    orbitRadius: 2.6,  orbitSpeed: 0.11,  orbitTilt: -0.20, scale: 0.002, info: 'Марсоход — 15 години, 45 км по повърхността' },
  { model: '/models/spacecraft/maven.glb',                 nameBg: 'МЕЙВЪН',                  parentBody: 'Mars',    orbitRadius: 3.0,  orbitSpeed: 0.10,  orbitTilt: 0.28,  scale: 0.002, info: 'Изследва горната атмосфера на Марс' },
  { model: '/models/spacecraft/mro.glb',                   nameBg: 'MRO',                     parentBody: 'Mars',    orbitRadius: 2.8,  orbitSpeed: 0.13,  orbitTilt: -0.12, scale: 0.002, info: 'Камера HiRISE — снимки на Марс с резолюция 30 см' },
  { model: '/models/spacecraft/mars-odyssey.glb',          nameBg: 'Марс Одисей',             parentBody: 'Mars',    orbitRadius: 3.2,  orbitSpeed: 0.09,  orbitTilt: 0.22,  scale: 0.002, info: 'Най-дълго работещият марсиански орбитер (от 2001)' },
  { model: '/models/spacecraft/mars-global-surveyor.glb',  nameBg: 'Марс Глоубъл Сървейър',   parentBody: 'Mars',    orbitRadius: 3.4,  orbitSpeed: 0.08,  orbitTilt: -0.18, scale: 0.002, info: 'Картографира Марс — работи 1997–2006' },
  { model: '/models/spacecraft/viking-lander.glb',         nameBg: 'Викинг 1',                parentBody: 'Mars',    orbitRadius: 2.1,  orbitSpeed: 0.16,  orbitTilt: 0.05,  scale: 0.002, info: 'Първото успешно кацане на Марс (1976)' },

  // ── Jupiter missions (3) ──
  { model: '/models/spacecraft/juno.glb',                  nameBg: 'Джуно',                   parentBody: 'Jupiter', orbitRadius: 4.5,  orbitSpeed: 0.15,  orbitTilt: 0.30,  scale: 0.006, info: 'В орбита около Юпитер от 2016 г.' },
  { model: '/models/spacecraft/galileo.glb',               nameBg: 'Галилео',                 parentBody: 'Jupiter', orbitRadius: 5.0,  orbitSpeed: 0.10,  orbitTilt: -0.15, scale: 0.003, info: 'Първата сонда в орбита около Юпитер — откри океан на Европа' },
  { model: '/models/spacecraft/pioneer-10.glb',            nameBg: 'Пионер 10',               parentBody: 'Jupiter', orbitRadius: 6.0,  orbitSpeed: 0.07,  orbitTilt: 0.20,  scale: 0.002, info: 'Първият апарат, достигнал Юпитер (1973)' },

  // ── Saturn (1) ──
  { model: '/models/spacecraft/cassini.glb',               nameBg: 'Касини',                  parentBody: 'Saturn',  orbitRadius: 4.0,  orbitSpeed: 0.10,  orbitTilt: -0.25, scale: 0.002, info: 'Изследва Сатурн 2004–2017 — откри океани на Енцелад' },

  // ── Venus (2) ──
  { model: '/models/spacecraft/magellan.glb',              nameBg: 'Магелан',                 parentBody: 'Venus',   orbitRadius: 3.0,  orbitSpeed: 0.12,  orbitTilt: 0.10,  scale: 0.002, info: 'Радарно картографиране на 98% от Венера (1990–1994)' },
  { model: '/models/spacecraft/apollo-soyuz.glb',          nameBg: 'Аполо-Союз',              parentBody: 'Earth',   orbitRadius: 1.5,  orbitSpeed: 0.29,  orbitTilt: 0.38,  scale: 0.002, info: 'Първата съвместна мисия САЩ-СССР (1975)' },

  // ── Mercury (1) ──
  { model: '/models/spacecraft/messenger.glb',             nameBg: 'МЕСИНДЖЪР',               parentBody: 'Mercury', orbitRadius: 2.5,  orbitSpeed: 0.20,  orbitTilt: 0.12,  scale: 0.002, info: 'Първата сонда в орбита около Меркурий' },

  // ── Asteroid/Comet missions (6) — orbit Sun at asteroid belt distance ──
  { model: '/models/spacecraft/dawn.glb',                  nameBg: 'Доун',                    parentBody: 'Sun',     orbitRadius: auToVisual(2.8),  orbitSpeed: 0.05, orbitTilt: 0.18,  scale: 0.002, info: 'Орбита около Веста и Церера в астероидния пояс' },
  { model: '/models/spacecraft/near-shoemaker.glb',        nameBg: 'НИЪР Шумейкър',           parentBody: 'Sun',     orbitRadius: auToVisual(1.8),  orbitSpeed: 0.07, orbitTilt: -0.22, scale: 0.002, info: 'Първото кацане на астероид — Ерос (2001)' },
  { model: '/models/spacecraft/osiris-rex.glb',            nameBg: 'ОСИРИС-Рекс',             parentBody: 'Sun',     orbitRadius: auToVisual(1.2),  orbitSpeed: 0.08, orbitTilt: 0.10,  scale: 0.002, info: 'Донесе проби от астероида Бену (2023)' },
  { model: '/models/spacecraft/deep-impact.glb',           nameBg: 'Дийп Импакт',             parentBody: 'Sun',     orbitRadius: auToVisual(2.5),  orbitSpeed: 0.05, orbitTilt: -0.30, scale: 0.002, info: 'Удари комета Темпел 1 за изследване (2005)' },
  { model: '/models/spacecraft/stardust.glb',              nameBg: 'Стардъст',                parentBody: 'Sun',     orbitRadius: auToVisual(2.2),  orbitSpeed: 0.06, orbitTilt: 0.15,  scale: 0.002, info: 'Първата мисия с проби от кометен прах' },
  { model: '/models/spacecraft/rosetta.glb',               nameBg: 'Розета',                  parentBody: 'Sun',     orbitRadius: auToVisual(3.5),  orbitSpeed: 0.04, orbitTilt: -0.08, scale: 0.002, info: 'Първото кацане на комета 67P (2014)' },
  { model: '/models/spacecraft/deep-space-1.glb',          nameBg: 'Дийп Спейс 1',            parentBody: 'Sun',     orbitRadius: auToVisual(1.5),  orbitSpeed: 0.07, orbitTilt: 0.25,  scale: 0.002, info: 'Тест на йонен двигател — прелетя покрай комета Борели' },

  // ── Deep space / L2 / heliosphere (3) ──
  { model: '/models/spacecraft/wmap.glb',                  nameBg: 'WMAP',                    parentBody: 'Sun',     orbitRadius: auToVisual(1.01), orbitSpeed: 0.10, orbitTilt: 0.04,  scale: 0.002, info: 'Картографира реликтовото излъчване от Големия взрив (L2)' },
  { model: '/models/spacecraft/voyager.glb',               nameBg: 'Вояджър 1',               parentBody: 'Sun',     orbitRadius: auToVisual(155),  orbitSpeed: 0.02, orbitTilt: 0.60,  scale: 0.38,  info: 'Най-далечният човешки обект — 155 AU от Слънцето' },
  { model: '/models/spacecraft/new-horizons.glb',          nameBg: 'Ню Хорайзънс',            parentBody: 'Sun',     orbitRadius: auToVisual(58),   orbitSpeed: 0.04, orbitTilt: -0.15, scale: 0.043, info: 'Прелетя покрай Плутон (2015), сега в пояса на Куипер' },
];

// ── Module-level scratch: avoid alloc in useFrame ──
const _parentPos = { x: 0, z: 0 };
const _scPos = new THREE.Vector3();

/** Find planet visual distance and compute its current orbit position */
function getParentPosition(parentBody: string, elapsed: number): { x: number; z: number } {
  if (parentBody === 'Sun') {
    _parentPos.x = 0;
    _parentPos.z = 0;
    return _parentPos;
  }

  const planet = PLANETS.find((p) => p.name === parentBody);
  if (!planet) {
    _parentPos.x = 0;
    _parentPos.z = 0;
    return _parentPos;
  }

  const speed = orbitSpeedFromPeriod(planet.orbitalPeriodDays);
  const M0 = (planet.meanAnomalyDeg * Math.PI) / 180;
  const angle = M0 + speed * elapsed;
  _parentPos.x = Math.cos(angle) * planet.distance;
  _parentPos.z = Math.sin(angle) * planet.distance;
  return _parentPos;
}

/** Compute current world position of a spacecraft (for POI panel).
 *  Pass elapsed = clock time in seconds (e.g. performance.now()/1000). */
export function getSpacecraftWorldPosition(data: SpacecraftData, elapsed: number): THREE.Vector3 {
  const parent = getParentPosition(data.parentBody, elapsed);
  const angle = elapsed * data.orbitSpeed;
  const cosT = Math.cos(data.orbitTilt);
  const sinT = Math.sin(data.orbitTilt);
  _scPos.set(
    parent.x + Math.cos(angle) * data.orbitRadius,
    Math.sin(angle) * data.orbitRadius * sinT,
    parent.z + Math.sin(angle) * data.orbitRadius * cosT,
  );
  return _scPos;
}

function SpacecraftModel({ data }: { data: SpacecraftData }) {
  const groupRef = useRef<THREE.Group>(null);
  const { scene } = useGLTF(data.model);

  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      useAppStore.getState().swapToSpacecraft(data.nameBg);
    },
    [data.nameBg],
  );

  useFrame(() => {
    if (!groupRef.current) return;
    const t = getSimTime();

    const parent = getParentPosition(data.parentBody, t);

    // Orbit around parent with tilt
    const angle = t * data.orbitSpeed;
    const cosT = Math.cos(data.orbitTilt);
    const sinT = Math.sin(data.orbitTilt);
    const ox = Math.cos(angle) * data.orbitRadius;
    const oy = Math.sin(angle) * data.orbitRadius * sinT;
    const oz = Math.sin(angle) * data.orbitRadius * cosT;

    groupRef.current.position.set(parent.x + ox, oy, parent.z + oz);

    // Keep updating camera target if following this spacecraft
    const target = useAppStore.getState().cameraTarget;
    if (target) {
      const dx = target.position.x - groupRef.current.position.x;
      const dz = target.position.z - groupRef.current.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < data.orbitRadius * 0.5 + 1) {
        target.position.copy(groupRef.current.position);
      }
    }

    // Very slow rotation
    groupRef.current.rotation.y += 0.0005;
  });

  return (
    <group ref={groupRef}>
      <Clone object={scene} scale={data.scale} />
      {/* Invisible hit area — large for easy clicking */}
      <mesh onClick={handleClick} visible={false}>
        <sphereGeometry args={[0.8, 8, 6]} />
        <meshBasicMaterial />
      </mesh>
      <Billboard follow lockX={false} lockY={false} lockZ={false}>
        <Text
          fontSize={0.35}
          color="#88bbff"
          anchorX="center"
          anchorY="bottom"
          position={[0, 0.15, 0]}
          outlineWidth={0.02}
          outlineColor="#000000"
        >
          {data.nameBg}
        </Text>
      </Billboard>
    </group>
  );
}

export function Satellites() {
  return (
    <>
      {SPACECRAFT.map((data) => (
        <SpacecraftModel key={data.nameBg} data={data} />
      ))}
    </>
  );
}
