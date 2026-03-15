interface OctreeObject {
  x: number;
  y: number;
  z: number;
}

export class OctreeNode {
  cx: number;
  cy: number;
  cz: number;
  half: number;
  depth: number;
  children: OctreeNode[] | null;
  objects: OctreeObject[];
  isLeaf: boolean;

  constructor(cx: number, cy: number, cz: number, half: number, depth = 0) {
    this.cx = cx;
    this.cy = cy;
    this.cz = cz;
    this.half = half;
    this.depth = depth;
    this.children = null;
    this.objects = [];
    this.isLeaf = true;
  }

  contains(x: number, y: number, z: number): boolean {
    return (
      x >= this.cx - this.half &&
      x <= this.cx + this.half &&
      y >= this.cy - this.half &&
      y <= this.cy + this.half &&
      z >= this.cz - this.half &&
      z <= this.cz + this.half
    );
  }

  insert(obj: OctreeObject, maxDepth = 5, maxObjects = 6): boolean {
    if (!this.contains(obj.x, obj.y, obj.z)) return false;

    if (this.isLeaf) {
      if (this.objects.length < maxObjects || this.depth >= maxDepth) {
        this.objects.push(obj);
        return true;
      }

      this.subdivide();

      // Redistribute existing objects into children
      const existing = this.objects;
      this.objects = [];
      for (const o of existing) {
        this.insertIntoChildren(o, maxDepth, maxObjects);
      }
    }

    return this.insertIntoChildren(obj, maxDepth, maxObjects);
  }

  private insertIntoChildren(obj: OctreeObject, maxDepth: number, maxObjects: number): boolean {
    if (!this.children) return false;
    for (const child of this.children) {
      if (child.insert(obj, maxDepth, maxObjects)) return true;
    }
    return false;
  }

  subdivide(): void {
    const h = this.half / 2;
    const d = this.depth + 1;
    this.isLeaf = false;
    this.children = [
      new OctreeNode(this.cx - h, this.cy - h, this.cz - h, h, d),
      new OctreeNode(this.cx + h, this.cy - h, this.cz - h, h, d),
      new OctreeNode(this.cx - h, this.cy + h, this.cz - h, h, d),
      new OctreeNode(this.cx + h, this.cy + h, this.cz - h, h, d),
      new OctreeNode(this.cx - h, this.cy - h, this.cz + h, h, d),
      new OctreeNode(this.cx + h, this.cy - h, this.cz + h, h, d),
      new OctreeNode(this.cx - h, this.cy + h, this.cz + h, h, d),
      new OctreeNode(this.cx + h, this.cy + h, this.cz + h, h, d),
    ];
  }

  allNodes(): OctreeNode[] {
    const result: OctreeNode[] = [this];
    if (this.children) {
      for (const child of this.children) {
        const childNodes = child.allNodes();
        for (let i = 0; i < childNodes.length; i++) {
          result.push(childNodes[i]);
        }
      }
    }
    return result;
  }

  queryRadius(px: number, py: number, pz: number, radius: number): OctreeNode[] {
    const result: OctreeNode[] = [];
    this.queryRadiusRecursive(px, py, pz, radius, result);
    return result;
  }

  private queryRadiusRecursive(
    px: number,
    py: number,
    pz: number,
    radius: number,
    result: OctreeNode[],
  ): void {
    // Check if the cube intersects the sphere
    // Find the closest point on the AABB to the sphere center
    const closestX = Math.max(this.cx - this.half, Math.min(px, this.cx + this.half));
    const closestY = Math.max(this.cy - this.half, Math.min(py, this.cy + this.half));
    const closestZ = Math.max(this.cz - this.half, Math.min(pz, this.cz + this.half));

    const dx = px - closestX;
    const dy = py - closestY;
    const dz = pz - closestZ;
    const distSq = dx * dx + dy * dy + dz * dz;

    if (distSq > radius * radius) return;

    result.push(this);

    if (this.children) {
      for (const child of this.children) {
        child.queryRadiusRecursive(px, py, pz, radius, result);
      }
    }
  }

  /**
   * Find all objects near a ray.  Uses ray-AABB slab intersection for tree
   * pruning, then angular distance at leaves.
   * @param ox,oy,oz  ray origin
   * @param dx,dy,dz  ray direction (must be normalized)
   * @param angularThreshold  max angle in radians between ray and object direction from origin
   */
  queryRay(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    angularThreshold: number,
  ): OctreeObject[] {
    // Linear margin: at the farthest octree extent, the angular threshold
    // maps to this perpendicular distance.  Conservative expansion for AABB test.
    const margin = angularThreshold * (this.half * 2);
    const results: OctreeObject[] = [];
    this.queryRayRecursive(ox, oy, oz, dx, dy, dz, margin, angularThreshold, results);
    return results;
  }

  private queryRayRecursive(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    margin: number,
    angularThreshold: number,
    results: OctreeObject[],
  ): void {
    if (!this.rayIntersectsAABB(ox, oy, oz, dx, dy, dz, margin)) return;

    if (this.isLeaf) {
      for (const obj of this.objects) {
        // Angular distance from ray direction to object direction from ray origin
        const rx = obj.x - ox;
        const ry = obj.y - oy;
        const rz = obj.z - oz;
        const len = Math.sqrt(rx * rx + ry * ry + rz * rz);
        if (len < 0.001) continue;
        const invLen = 1 / len;
        const dot = rx * invLen * dx + ry * invLen * dy + rz * invLen * dz;
        if (dot >= Math.cos(angularThreshold)) {
          results.push(obj);
        }
      }
      return;
    }

    if (this.children) {
      for (const child of this.children) {
        child.queryRayRecursive(ox, oy, oz, dx, dy, dz, margin, angularThreshold, results);
      }
    }
  }

  /** Ray-AABB intersection (slab method) with margin expansion. */
  private rayIntersectsAABB(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    margin: number,
  ): boolean {
    const minX = this.cx - this.half - margin;
    const maxX = this.cx + this.half + margin;
    const minY = this.cy - this.half - margin;
    const maxY = this.cy + this.half + margin;
    const minZ = this.cz - this.half - margin;
    const maxZ = this.cz + this.half + margin;

    let tmin = -Infinity;
    let tmax = Infinity;

    if (Math.abs(dx) > 1e-8) {
      const t1 = (minX - ox) / dx;
      const t2 = (maxX - ox) / dx;
      tmin = Math.max(tmin, Math.min(t1, t2));
      tmax = Math.min(tmax, Math.max(t1, t2));
    } else if (ox < minX || ox > maxX) {
      return false;
    }

    if (Math.abs(dy) > 1e-8) {
      const t1 = (minY - oy) / dy;
      const t2 = (maxY - oy) / dy;
      tmin = Math.max(tmin, Math.min(t1, t2));
      tmax = Math.min(tmax, Math.max(t1, t2));
    } else if (oy < minY || oy > maxY) {
      return false;
    }

    if (Math.abs(dz) > 1e-8) {
      const t1 = (minZ - oz) / dz;
      const t2 = (maxZ - oz) / dz;
      tmin = Math.max(tmin, Math.min(t1, t2));
      tmax = Math.min(tmax, Math.max(t1, t2));
    } else if (oz < minZ || oz > maxZ) {
      return false;
    }

    return tmax >= Math.max(tmin, 0);
  }

  objectCount(): number {
    let count = this.objects.length;
    if (this.children) {
      for (const child of this.children) {
        count += child.objectCount();
      }
    }
    return count;
  }
}

/**
 * Returns 72 numbers (12 edges x 2 vertices x 3 components) representing
 * the wireframe edges of an axis-aligned cube centered at (cx,cy,cz) with half-extent h.
 */
export function boxEdges(cx: number, cy: number, cz: number, h: number): number[] {
  const ax = cx - h;
  const ay = cy - h;
  const az = cz - h;
  const bx = cx + h;
  const by = cy + h;
  const bz = cz + h;

  return [
    // Bottom face edges (y = ay)
    ax,
    ay,
    az,
    bx,
    ay,
    az,
    ax,
    ay,
    az,
    ax,
    by,
    az,
    ax,
    ay,
    az,
    ax,
    ay,
    bz,
    // Top-far corner edges
    bx,
    by,
    bz,
    ax,
    by,
    bz,
    bx,
    by,
    bz,
    bx,
    ay,
    bz,
    bx,
    by,
    bz,
    bx,
    by,
    az,
    // Remaining connecting edges
    ax,
    by,
    az,
    bx,
    by,
    az,
    ax,
    by,
    az,
    ax,
    by,
    bz,
    bx,
    ay,
    az,
    bx,
    by,
    az,
    bx,
    ay,
    az,
    bx,
    ay,
    bz,
    ax,
    ay,
    bz,
    bx,
    ay,
    bz,
    ax,
    ay,
    bz,
    ax,
    by,
    bz,
  ];
}
