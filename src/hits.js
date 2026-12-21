/* Everything you can point at registers here. A hit is only active while the
   mesh and all its parents are visible.
   hit = {
     onSelect(i)            click / trigger released without dragging
     onHover(on)            pointer entered / left
     onPoint(i)             every frame while pointed at (i = intersection)
     onDragStart(i) / onDrag(ray) / onDragEnd()   trigger held + moved
     onScroll(amount, i)    mouse wheel / thumbstick up-down while pointed at
     test(i) → bool         optional: ignore parts (e.g. outside a window)
   } */
export const hits = [];

export function makeHit(mesh, hit) {
  mesh.userData.hit = hit;
  hits.push(mesh);
  return mesh;
}

export function removeHits(root) {
  root.traverse((o) => {
    const i = hits.indexOf(o);
    if (i !== -1) hits.splice(i, 1);
  });
}
