import { TDObject, TDType, Vec2TD } from "../lang/td.ts";
import { random, SeededRandom } from "./random.ts"
import { Numeric } from "./utils.ts";
import { v2, v2m, Vec2 } from "./vec2.ts";

export type Orientation=0|1|2|3
export type RadAngle=number
export type DegAngle=number
export const π = 3.141592
export const π2 = 3.141592*2
export const τ = 1.570796

/*const prime1 = BigInt("2654435761")
const prime2 = BigInt("2246822519")*/

export enum RotationMode{
    null,
    limited,
    full
}
export interface PolarMovement{
    dir:number
    scale:number
}
export const Angle=Object.freeze({
    deg2rad(angle:DegAngle):RadAngle{
        return angle* Math.PI / 180
    },
    rad2deg(angle:RadAngle):DegAngle {
        return angle * 180 / Math.PI
    },
    normalize(a: RadAngle): number {
        return Numeric.abs_module(a - π, τ) - π
    },
    loop_rad(a:RadAngle){
        a = (a + π) % π2
        if (a < 0) a += π2
        return a - π
    },
    rad2side(angle:RadAngle):Orientation{
        return ((Math.round(angle/(Math.PI/2))%4)+4)%4 as Orientation
    },
    side2rad(side:Orientation){
        return side*Math.PI/2
    },
    side2deg(side:Orientation){
        switch(side){
            case 0:
                return 0
            case 1:
                return 90
            case 2:
                return 180
            case 3:
                return -90
        }
    },
    random_rotation_modded(mode:RotationMode):RadAngle{
        switch(mode){
            case RotationMode.null:
                return 0
            case RotationMode.limited:
                return random.choose([rotationFull.left,rotationFull.right,rotationFull.bottom,rotationFull.top])
            case RotationMode.full:
                return random.float(-3.141592,3.141592)
        }
    },
    delta_rad(a:number,b:number):number{
        let delta = a - b;
        while (delta > Math.PI) {
            delta -= 2 * Math.PI;
        }
        while (delta < -Math.PI) {
            delta += 2 * Math.PI;
        }
        return delta;
    },
    add_orientation(a: Orientation, b: Orientation): Orientation {
        return ((a + b) % 4 + 4) % 4 as Orientation
    }
})
export const rotationFull={
    right:0,
    left:Angle.deg2rad(-180),
    bottom:Angle.deg2rad(90),
    top:Angle.deg2rad(-90),
}
export function SmoothShape2D(polygon: Vec2[], subdivisions: number = 8): Vec2[] {
    if (polygon.length < 3) return polygon;

    const result: Vec2[] = [];
    const n = polygon.length;

    const points = [...polygon, polygon[0], polygon[1], polygon[2]];

    for (let i = 0; i < n; i++) {
        const p0 = points[i];
        const p1 = points[i + 1];
        const p2 = points[i + 2];
        const p3 = points[i + 3];

        for (let t = 0; t < subdivisions; t++) {
            const tt = t / subdivisions;
            const tt2 = tt * tt;
            const tt3 = tt2 * tt;

            const x = 0.5 * (
                (2 * p1.x) +
                (-p0.x + p2.x) * tt +
                (2*p0.x - 5*p1.x + 4*p2.x - p3.x) * tt2 +
                (-p0.x + 3*p1.x - 3*p2.x + p3.x) * tt3
            );

            const y = 0.5 * (
                (2 * p1.y) +
                (-p0.y + p2.y) * tt +
                (2*p0.y - 5*p1.y + 4*p2.y - p3.y) * tt2 +
                (-p0.y + 3*p1.y - 3*p2.y + p3.y) * tt3
            );

            result.push(v2(x, y));
        }
    }

    return result;
}

export type OverlapCollision2D={
    dir:Vec2
    pen:number
}
export const Collision=Object.freeze({
    circle_with_circle(circle_1_radius:number,circle_2_radius:number,circle_1_position:Vec2,circle_2_position:Vec2){
        return v2.distance(circle_1_position,circle_2_position)<circle_1_radius+circle_2_radius
    },
    rect_with_rect(rect_1_min:Vec2,rect_2_min:Vec2,rect_1_max:Vec2,rect_2_max:Vec2){
        return v2.greater(rect_1_max,rect_2_min)&&v2.less(rect_1_min,rect_2_max)
    },
    circle_with_rect(circle_position: Vec2, circle_radius: number, rect_min: Vec2, rect_max: Vec2): boolean {
        const closest=v2.clamp2(circle_position, rect_min, rect_max)
        const distSq=v2.distanceSquared(circle_position, closest)
        return distSq<=(circle_radius*circle_radius)
    },
    circle_with_rect_ov(circle_pos: Vec2, radius: number, rect_min: Vec2, rect_max: Vec2) {
        if(circle_pos.x>rect_min.x&&circle_pos.x<rect_max.x&&circle_pos.y>rect_min.y&&circle_pos.y<rect_max.y) {
            const left = circle_pos.x - rect_min.x
            const right = rect_max.x - circle_pos.x
            const top = circle_pos.y - rect_min.y
            const bottom = rect_max.y - circle_pos.y

            const minDist = Math.min(left, right, top, bottom)

            if(minDist === left) {
                return { dir: v2(1, 0), pen: left + radius }
            }
            if(minDist === right) {
                return { dir: v2(-1, 0), pen: right + radius }
            }
            if (minDist === top) {
                return { dir: v2(0, 1), pen: top + radius }
            }
            return { dir: v2(0, -1), pen: bottom + radius }
        }
        const closest = v2.clamp2(circle_pos, rect_min, rect_max)
        const diff = v2.sub(closest, circle_pos)
        const distSq = v2.squared(diff)
        if (distSq<radius*radius) {
            const dist = Math.sqrt(distSq)
            return {
                dir: dist>0.00001?v2.scale(diff,1/dist):v2(1, 0),
                pen: radius - dist
            }
        }
        return undefined
    },
    distToSegmentSq(p: Vec2, a: Vec2, b: Vec2) {
        const ab = v2.sub(b, a);
        const c = v2.dot(v2.sub(p, a), ab) / v2.dot(ab, ab);
        const d = v2.add(a, v2.scale(ab, Math.max(0, Math.min(1, c))));
        const e = v2.sub(d, p);
        return v2.dot(e, e);
    },

    distToPolygonSq(p: Vec2, poly: Vec2[]) {
        let closestDistSq = Number.MAX_VALUE;
        for (let i = 0; i < poly.length; i++) {
            const a = poly[i];
            const b = (i === poly.length - 1) ? poly[0] : poly[i + 1];
            const distSq = Collision.distToSegmentSq(p, a, b);
            if (distSq < closestDistSq) {
                closestDistSq = distSq;
            }
        }
        return closestDistSq;
    },

    distToPolygon(p: Vec2, poly: Vec2[]) {
        return Math.sqrt(Collision.distToPolygonSq(p, poly));
    },

    rayIntersectsLine(origin: Vec2, direction: Vec2, a: Vec2, b: Vec2): number | null {
        const ab = v2.sub(b, a);
        const perp = v2(ab.y, -ab.x);
        const perpDotDir = v2.dot(direction, perp);

        if (Math.abs(perpDotDir) <= 1e-7) return null; // paralelo

        const d = v2.sub(a, origin);
        const distAlongRay = v2.dot(perp, d) / perpDotDir;
        const distAlongLine = v2.dot(v2(direction.y, -direction.x), d) / perpDotDir;

        return distAlongRay >= 0 && distAlongLine >= 0 && distAlongLine <= 1
            ? distAlongRay
            : null;
    },

    rayIntersectsPolygon(origin: Vec2, direction: Vec2, poly: Vec2[]): number | null {
        let t = Number.MAX_VALUE;
        let hit = false;

        for (let i = 0, len = poly.length, j = len - 1; i < len; j = i++) {
            const dist = Collision.rayIntersectsLine(origin, direction, poly[j], poly[i]);
            if (dist !== null && dist < t) {
                hit = true;
                t = dist;
            }
        }
        return hit ? t : null;
    },
    pointInPolygon(p: Vec2, poly: Vec2[]): boolean {
        let inside = false
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const xi = poly[i].x, yi = poly[i].y
            const xj = poly[j].x, yj = poly[j].y
            const intersect =
                ((yi > p.y) !== (yj > p.y)) &&
                (p.x < (xj - xi) * (p.y - yi) / (yj - yi) + xi)
            if (intersect) inside = !inside
        }
        return inside
    },
    polygon_with_point(poly: Vec2[], point: Vec2) {
        return Collision.pointInPolygon(point, poly);
    },

    polygon_with_circle(poly: Vec2[], circlePos: Vec2, radius: number) {
        if (Collision.pointInPolygon(circlePos, poly)) return true;

        for (let i = 0; i < poly.length; i++) {
            const a = poly[i];
            const b = (i === poly.length - 1) ? poly[0] : poly[i + 1];
            if (Collision.distToSegmentSq(circlePos, a, b) <= radius * radius) {
                return true;
            }
        }
        return false;
    },

    polygon_with_polygon(polyA: Vec2[], polyB: Vec2[]) {
        for (const p of polyA) if (Collision.pointInPolygon(p, polyB)) return true;
        for (const p of polyB) if (Collision.pointInPolygon(p, polyA)) return true;

        for (let i = 0; i < polyA.length; i++) {
            const a1 = polyA[i];
            const a2 = polyA[(i + 1) % polyA.length];
            for (let j = 0; j < polyB.length; j++) {
                const b1 = polyB[j];
                const b2 = polyB[(j + 1) % polyB.length];
                if (Collision.segment_intersection(a1, a2, b1, b2)) return true;
            }
        }
        return false;
    },

    segment_intersect(p1: Vec2, p2: Vec2, q1: Vec2, q2: Vec2) {
        function ccw(a: Vec2, b: Vec2, c: Vec2) {
            return (c.y - a.y) * (b.x - a.x) > (b.y - a.y) * (c.x - a.x);
        }
        return ccw(p1, q1, q2) !== ccw(p2, q1, q2) &&
            ccw(p1, p2, q1) !== ccw(p1, p2, q2);
    },
    segment_intersection(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): { point: Vec2 } | null {
        const r = v2.sub(a2, a1)
        const s = v2.sub(b2, b1)

        const denom = r.x * s.y - r.y * s.x
        if (Math.abs(denom) < 0.00001) return null

        const u = ((b1.x - a1.x) * r.y - (b1.y - a1.y) * r.x) / denom
        const t = ((b1.x - a1.x) * s.y - (b1.y - a1.y) * s.x) / denom

        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
            return {
                point: v2(
                    a1.x + t * r.x,
                    a1.y + t * r.y
                )
            }
        }

        return null
    }
})
export interface Rect{
    min:Vec2
    max:Vec2
}
export const RectTD:TDObject={
    type:TDType.object,
    content:[
        {name:"min",content:Vec2TD},
        {name:"max",content:Vec2TD},
    ]
}
function rect_new(min:Vec2,max:Vec2):Rect{
    return {min,max}
}
export const rect=Object.assign(rect_new,Object.freeze({
    new(min:Vec2,max:Vec2){
        return {min,max}
    },
    centered(pos:Vec2,size:Vec2){
        return {min:pos,max:v2.add(pos,size)}
    },
    create(x:number,y:number,width:number,height:number){
        const pos=v2(x,y)
        const size=v2(width,height)
        v2m.add(size,size,pos)
        return {
            min:pos,
            max:size
        }
    },

    manager:{
        from_rects_group(dest:Rect,group:Rect[]){
            v2m.single(dest.min,Infinity)
            v2m.single(dest.max,-Infinity)

            for(const r of group){
                if(r.min.x<dest.min.x)dest.min.x=r.min.x
                if(r.min.y<dest.min.y)dest.min.y=r.min.y
                if(r.max.x>dest.max.x)dest.max.x=r.max.x
                if(r.max.y>dest.max.y)dest.max.y=r.max.y
            }
        }
    }
}))

export type Polygon2D=Vec2[]
export const polygon2={
    clone(points:Polygon2D):Polygon2D{
        const ret: Polygon2D = []
        for (const point of points) {
            ret.push(v2.clone(point))
        }
        return ret
    },
    center(points: Polygon2D): Vec2 {
        let x = 0
        let y = 0
        for(const p of points){
            x += p.x
            y += p.y
        }
        return v2(x / points.length,y / points.length)
    },
    move(points:Polygon2D,position:Vec2):Polygon2D{
        const ret: Polygon2D = []
        for (const point of points) {
            ret.push(v2.add(position,point))
        }
        return ret
    },
    scale(points: Polygon2D, scale: number,center?:Vec2): Polygon2D {
        if(!center)center=this.center(points)
        const ret: Polygon2D = []
        for (const point of points) {
            const dir = v2.sub(point, center)
            ret.push(
                v2.add(
                    center,
                    v2.scale(dir, scale)
                )
            )
        }
        return ret
    },
    offset_polygon(points: Polygon2D, amount: number): Polygon2D {
        const out: Polygon2D = []
        for(let i = 0; i < points.length; i++){
            const prev = points[(i - 1 + points.length) % points.length]
            const cur = points[i]
            const next = points[(i + 1) % points.length]
            const edge1 = v2.normalizeSafe(v2.sub(cur, prev),v2(1,0))
            const edge2 = v2.normalizeSafe(v2.sub(next, cur),v2(1,0))

            const normal1 = v2(-edge1.y, edge1.x)
            const normal2 = v2(-edge2.y, edge2.x)

            const normal = v2.normalizeSafe(v2.add(normal1, normal2), normal1)
            const d = Math.max(0.15,v2.dot(normal, normal1))

            out.push(v2.add(cur,v2.scale(normal, amount / d)))
        }

        return out
    },
    jagged_rectangle(min: Vec2,max: Vec2,spacing: number,variation: number,random: SeededRandom): Polygon2D {
        const topLeft = v2.clone(min)
        const topRight = v2(max.x, min.y)
        const bottomRight = v2.clone(max)
        const bottomLeft = v2(min.x, max.y)
        if (variation === 0) {
            return [
                topLeft,
                topRight,
                bottomRight,
                bottomLeft
            ]
        }
        const points:Vec2[]=[]
        variation = variation / 2
        for(let x = topLeft.x + spacing; x < topRight.x; x += spacing) {
            points.push(v2(x, topLeft.y + random.float(-variation, variation)))
        }
        for(let y = topRight.y + spacing; y < bottomRight.y; y += spacing) {
            points.push(v2(topRight.x + random.float(-variation, variation), y))
        }
        for(let x = bottomRight.x - spacing; x > bottomLeft.x; x -= spacing) {
            points.push(v2(x, bottomRight.y + random.float(-variation, variation)))
        }
        for(let y = bottomLeft.y - spacing; y > topLeft.y; y -= spacing) {
            points.push(v2(bottomLeft.x+random.float(-variation, variation), y))
        }

        return points;
    },
    from_point_line(points: { position: Vec2, width: number }[],padding: number = 0): Polygon2D {
        if(points.length < 2)return []
        const top:Vec2[]=[]
        const bottom:Vec2[]=[]
        for (let i = 0; i < points.length; i++) {
            const cur = points[i].position
            const prev = points[Math.max(i - 1, 0)].position
            const next = points[Math.min(i + 1, points.length - 1)].position

            const tangent = v2.normalizeSafe(v2.sub(next, prev), v2(1, 0))
            const normal = v2(-tangent.y, tangent.x)

            const half = points[i].width * 0.5 + padding

            top.push(v2.add(cur, v2.scale(normal, half)))
            bottom.push(v2.sub(cur, v2.scale(normal, half)))
        }

        const poly = [...top, ...bottom.reverse()]

        return this.clean_polygon(poly)
    },
    clean_polygon(points: Vec2[], eps = 1e-5):Polygon2D{
        if (points.length<=3) return points.slice()
        const tmp: Vec2[] = []
        for (let i = 0; i < points.length; i++) {
            const p = points[i]
            const prev = tmp[tmp.length - 1]
            if (!prev || v2.distanceSquared(prev, p) > eps * eps) {
                tmp.push(p)
            }
        }

        const out: Vec2[] = []
        for (let i = 0; i < tmp.length; i++) {
            const a = tmp[(i - 1 + tmp.length) % tmp.length]
            const b = tmp[i]
            const c = tmp[(i + 1) % tmp.length]
            const ab = v2.sub(b, a)
            const bc = v2.sub(c, b)
            const cross = Math.abs(ab.x * bc.y - ab.y * bc.x)
            if (cross > eps) out.push(b)
        }
        return out.length ? out : tmp
    },
    subdivide_polygon(points: Polygon2D,passes = 1): Polygon2D {
        points = points.slice()
        for(let p = 0; p < passes; p++){
            const out:Polygon2D=[]
            for(let i = 0; i < points.length; i++){
                const a = points[i]
                const b = points[(i + 1) % points.length]
                out.push(a)
                out.push(
                    v2.lerp(a,b,0.5)
                )
            }
            points = out
        }
        return points
    },
    generate_shape(center: Vec2,radius: number,points: number): Polygon2D {
        const out:Polygon2D=[]
        for(let i = 0; i < points; i++){
            const t = i / points
            const angle = t * Math.PI * 2
            out.push(v2(center.x + Math.cos(angle) * radius,center.y + Math.sin(angle) * radius))
        }
        return out
    },
    distort_polygon(points: Polygon2D,variation: number,passes:number,variation_decay:number,random: SeededRandom): Polygon2D {
        points = points.slice()
        for(let p = 0; p < passes; p++){
            const out:Polygon2D=[]
            for(let i = 0; i < points.length; i++){
                const a = points[i]
                const b = points[(i + 1) % points.length]
                const edge = v2.sub(b,a)
                const normal = v2.normalizeSafe(v2(-edge.y,edge.x),v2(1,0))
                const mid = v2.lerp(a,b,0.5)
                const dist = random.float(-variation,variation)
                const displaced = v2.add(mid,v2.scale(normal,dist))
                out.push(a)
                out.push(displaced)
            }
            points = out
            variation *= variation_decay
        }
        return points
    },
    island_silhouette(center: Vec2,radius: number,points: number,variation: number,passes:number,variation_decay:number,random: SeededRandom): Polygon2D {
        let poly = this.generate_shape(center, radius, points)
        poly = this.distort_polygon(poly,variation,passes,variation_decay,random)
        return this.clean_polygon(poly);
    },
}
export interface PackedRect<T> {
    x: number
    y: number
    w: number
    h: number
    data: T
}

interface SkylineNode {
    x: number
    y: number
    width: number
}

export interface Bin<T> {
    width: number
    height: number
    rects: PackedRect<T>[]
    skyline: SkylineNode[]
}

export class RectPacker<T> {
    bins: Bin<T>[] = []

    constructor(
        public maxWidth: number,
        public maxHeight: number,
        public margin: number = 0
    ) {}

    add(w: number, h: number, data: T) {
        const paddedW = w + this.margin * 2
        const paddedH = h + this.margin * 2

        if (
            paddedW > this.maxWidth ||
            paddedH > this.maxHeight
        ) {
            throw new Error("Rect too big for bin")
        }

        // Primeiro tenta os bins existentes.
        for (const bin of this.bins) {
            const pos = this.tryPlace(bin, paddedW, paddedH)

            if (pos) {
                this.place(
                    bin,
                    pos.index,
                    pos.x,
                    pos.y,
                    paddedW,
                    paddedH
                )

                bin.rects.push({
                    x: pos.x + this.margin,
                    y: pos.y + this.margin,
                    w,
                    h,
                    data
                })

                return
            }
        }

        const bin: Bin<T> = {
            width: this.maxWidth,
            height: this.maxHeight,
            rects: [],
            skyline: [{
                x: 0,
                y: 0,
                width: this.maxWidth
            }]
        }

        const pos = this.tryPlace(
            bin,
            paddedW,
            paddedH
        )

        if (!pos) {
            throw new Error("Rect too big for bin")
        }

        this.place(
            bin,
            pos.index,
            pos.x,
            pos.y,
            paddedW,
            paddedH
        )

        bin.rects.push({
            x: pos.x + this.margin,
            y: pos.y + this.margin,
            w,
            h,
            data
        })

        this.bins.push(bin)
    }

    private tryPlace(
        bin: Bin<T>,
        w: number,
        h: number
    ): { x: number, y: number, index: number } | undefined {

        let bestX = 0
        let bestY = Infinity
        let bestIndex = -1

        const skyline = bin.skyline

        for (let i = 0; i < skyline.length; i++) {
            const node = skyline[i]

            if (node.x + w > bin.width)
                break

            let x = node.x
            let y = node.y
            let widthLeft = w

            let j = i

            while (widthLeft > 0) {
                const current = skyline[j]

                if (current.y > y)
                    y = current.y

                if (y + h > bin.height)
                    break

                widthLeft -= current.width
                j++

                if (j >= skyline.length && widthLeft > 0)
                    break
            }

            if (widthLeft > 0)
                continue

            // Bottom-left heuristic:
            // menor Y primeiro, depois menor X.
            if (
                y < bestY ||
                (y === bestY && x < bestX)
            ) {
                bestX = x
                bestY = y
                bestIndex = i
            }
        }

        if (bestIndex < 0)
            return undefined

        return {
            x: bestX,
            y: bestY,
            index: bestIndex
        }
    }

    private place(
        bin: Bin<T>,
        index: number,
        x: number,
        y: number,
        w: number,
        h: number
    ) {
        const skyline = bin.skyline

        const newNode: SkylineNode = {
            x,
            y: y + h,
            width: w
        }

        skyline.splice(index, 0, newNode)

        // Remove/encurta nós cobertos pelo novo retângulo.
        const endX = x + w

        for (
            let i = index + 1;
            i < skyline.length;
        ) {
            const node = skyline[i]

            if (node.x >= endX)
                break

            const overlap = endX - node.x

            if (overlap >= node.width) {
                skyline.splice(i, 1)
            } else {
                node.x += overlap
                node.width -= overlap
                break
            }
        }

        for (let i = 0; i < skyline.length - 1;) {
            const a = skyline[i]
            const b = skyline[i + 1]

            if (a.y === b.y) {
                a.width += b.width
                skyline.splice(i + 1, 1)
            } else {
                i++
            }
        }
    }
}
export const circle={
    random_point_inside(center:Vec2,radius:number){
        const angle = random.float(0,Math.PI*2)
        const length = random.float(0,radius)
        return v2(center.x+(Math.cos(angle)*length),center.y+(Math.sin(angle)*length))
    }
}