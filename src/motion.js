import { Box3, Euler, Matrix4, Quaternion, Vector3 } from 'three';

const { sin, cos, PI } = Math;
const v = (x, y, z) => new Vector3(x, y, z);
const turn = (x, y, z) => new Quaternion().setFromEuler(new Euler(x, y, z));
const diff = (to, from) => new Vector3().subVectors(to, from);
function ease(value) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

// A direction alone leaves roll undetermined. The second vector keeps elbows,
// knees and the backs of the hands facing the right way during a gesture.
function basis(direction, up) {
  const x = direction.clone().normalize();
  const z = v().crossVectors(x, up).normalize();
  const y = v().crossVectors(z, x);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
}

// Two-bone inverse kinematics. Reach toward a wrist or ankle target without
// stretching bones; the pole gives the direction in which the joint bends.
function limb(upper, lower, end, isArm) {
  const a = lower.offset.length(), b = end.offset.length();
  const bend = isArm ? v().crossVectors(lower.offset, end.offset) :
    v().crossVectors(v(0, 0, 1), lower.offset);
  const first = basis(lower.offset, bend).invert();
  const second = basis(end.offset, bend).invert();
  return function reach(goal, pole) {
    const axis = diff(goal, upper.anchor());
    const d = Math.max(Math.abs(a - b) + 0.0001, Math.min(a + b - 0.0001, axis.length()));
    axis.normalize();
    const along = (a * a + d * d - b * b) / (2 * d);
    const offset = Math.sqrt(Math.max(0, a * a - along * along));
    const normal = v().crossVectors(pole, axis).normalize();
    const mid = v().crossVectors(axis, normal).multiplyScalar(offset).addScaledVector(axis, along);
    upper.apply(basis(mid, normal).multiply(first));
    lower.apply(basis(axis.multiplyScalar(d).sub(mid), normal).multiply(second));
  };
}

// Work in the scene's rest coordinates (metres, Y up, Z forward). The
// renderer is free to scale, translate or mirror the whole scene separately.
function readRig(root) {
  root.updateWorldMatrix(true, true);
  const inverseRoot = root.matrixWorld.clone().invert();
  const joints = {};
  const face = [];
  root.traverse(node => {
    for (const [name, index] of Object.entries(node.morphTargetDictionary ?? {})) {
      if (/^(eyeBlink|eyeWide|mouthSmile|mouthFrown|browDown|browInnerUp|jawOpen)/.test(name)) {
        face.push({ node, index, name: name.replace(/Left$|Right$/, '') });
      }
    }
    if (!node.isBone) return;
    const name = node.name.replace(/^mixamorig:?/, '');
    const parent = joints[node.parent.name.replace(/^mixamorig:?/, '')];
    const matrix = new Matrix4().multiplyMatrices(inverseRoot, node.matrixWorld);
    const position = v().setFromMatrixPosition(matrix);
    const bind = new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(matrix));
    const parentInverse = node.quaternion.clone().multiply(bind.clone().invert());
    joints[name] = {
      node, position, from: node.quaternion.clone(),
      offset: parent ? diff(position, parent.position) : position,
      anchor() {
        return this.offset.clone().applyQuaternion(parent.rotation).add(parent.point);
      },
      apply(rotation, point) {
        this.rotation = rotation;
        this.point = point || this.anchor();
        // Convert a world-space change from bind pose to the bone's local rotation.
        this.target = parentInverse.clone();
        if (parent) this.target.multiply(parent.rotation.clone().invert());
        this.target.multiply(rotation).multiply(bind);
      }
    };
  });
  return { joints, face };
}

function side(joints, name, sign) {
  const get = part => joints[name + part];
  const arm = get('Arm'), hand = get('Hand'), foot = get('Foot');
  const knuckles = diff(get('HandIndex1').offset, get('HandPinky1').offset).normalize();
  const thumb = get('HandThumb1');
  const restThumb = new Quaternion().setFromUnitVectors(
    get('HandThumb2').offset.clone().normalize(), get('HandMiddle1').offset.clone().normalize());
  const handBind = basis(get('HandMiddle1').offset, knuckles).invert();
  const fingers = ['Index', 'Middle', 'Ring', 'Pinky'].map(name =>
    [get('Hand' + name + '1'), get('Hand' + name + '2')]);
  return {
    sign, hand, arm, foot, handBind, shoulder: get('Shoulder'),
    thigh: get('UpLeg'), knee: get('Leg'),
    relax(amount) {
      thumb.apply(hand.rotation.clone().multiply(new Quaternion().slerp(restThumb, amount * 0.5)));
      fingers.forEach(([first, second], i) => {
        const bend = new Quaternion().setFromAxisAngle(knuckles, -sign * amount * (0.09 + i * 0.035));
        first.apply(hand.rotation.clone().multiply(bend));
        second.apply(first.rotation.clone().multiply(bend));
      });
    },
    leg: limb(get('UpLeg'), get('Leg'), foot, false),
    reach: limb(arm, get('ForeArm'), hand, true),
    length: get('ForeArm').offset.length() + hand.offset.length()
  };
}

// Both eye surfaces share a pivot per side. The exported rigs have no eye
// bones. Rotate the original vertices, never the result of the previous frame.
function eyeMotion(root) {
  const parts = ['eyes', 'iris'].map(name => root.getObjectByName(name)?.geometry);
  if (parts.some(part => !part)) return () => {};
  const centers = [-1, 1].map(sign => {
    const bounds = new Box3();
    const p = parts[0].attributes.position;
    const point = v();
    for (let i = 0; i < p.count; i++) {
      if (p.getX(i) * sign < 0) continue;
      bounds.expandByPoint(point.fromBufferAttribute(p, i));
    }
    // Only the visible hemisphere is modelled. Estimate radius from width.
    const center = bounds.getCenter(v());
    center.z = bounds.max.z - bounds.getSize(v()).x / 2;
    return center;
  });
  if (centers.some(center => !Number.isFinite(center.z))) return () => {};
  const rest = parts.map(({ attributes: { position, normal } }) => ({
    position, normal, vertices: Array.from({ length: position.count }, (_, i) => ({
      pos: v().fromBufferAttribute(position, i),
      norm: v().fromBufferAttribute(normal, i),
      center: centers[Number(position.getX(i) > 0)]
    }))
  }));
  const point = v();
  let lastYaw = 0, lastPitch = 0;
  return (yaw, pitch, blend) => {
    if (lastYaw === yaw && lastPitch === pitch) return;
    lastYaw = (1 - blend) * lastYaw + blend * yaw;
    lastPitch = (1 - blend) * lastPitch + blend * pitch;
    const rotation = turn(lastPitch, lastYaw, 0);
    for (const { position, normal, vertices } of rest) {
      for (let i = 0; i < vertices.length; i++) {
        const { pos, norm, center } = vertices[i];
        point.copy(pos).sub(center).applyQuaternion(rotation).add(center);
        position.setXYZ(i, point.x, point.y, point.z);
        point.copy(norm).applyQuaternion(rotation);
        normal.setXYZ(i, point.x, point.y, point.z);
      }
      position.needsUpdate = normal.needsUpdate = true;
    }
  };
}

function animateFace(face, expression, animation, t, still, blend) {
  // A blink closes faster than it opens. Vary the gaps instead of blinking
  // on the same beat as breathing or turning the head.
  const phase = t % 15;
  let blink = 0;
  for (const start of [1.85, 5.6, 8.35, 8.76, 13.32]) {
    const age = phase - start;
    if (age >= 0 && age < 0.23) blink = ease(age / 0.075) * ease((0.23 - age) / 0.125);
  }
  const reaction = expression === 'surprised' ? (still ? 0.7 : 1 - 0.62 * ease((t - 0.4) / 1.4)) : 0;
  const smile = animation === 'smile' ? (still ? 0.72 : ease(t / 0.78) * (0.66 + 0.08 * sin(t * 1.8))) :
    expression === 'happy' ? 0.6 : expression === 'neutral' ? 0.12 : 0;
  const sleepy = animation === 'sleep';
  const squint = sleepy ? 1 : expression === 'angry' ? 0.16 :
    expression === 'sad' ? 0.14 : 0.018 + 0.112 * smile;
  const values = {
    eyeBlink: squint + blink * (1 - squint),
    mouthSmile: sleepy ? 0 : smile,
    mouthFrown: expression === 'sad' ? 0.38 : expression === 'angry' ? 0.19 : 0,
    browDown: expression === 'angry' ? 0.68 : 0,
    browInnerUp: expression === 'sad' ? 0.55 : 0.45 * reaction + 0.065 * smile,
    eyeWide: 0.32 * reaction * (1 - blink),
    jawOpen: 0.075 * reaction
  };
  for (const morph of face) {
    morph.node.morphTargetInfluences[morph.index] =
      (morph.from ?? 0) * (1 - blend) + values[morph.name] * blend;
  }
}

export function createMotion(root) {
  const { joints, face } = readRig(root);
  const moveEyes = eyeMotion(root);
  const pants = root.getObjectByName('pants');
  const volume = key => pants?.morphTargetInfluences?.[pants.morphTargetDictionary?.[key]] ?? 0;
  const bones = Object.values(joints);
  const { Hips, Spine, Spine1, Spine2, Neck, Head } = joints;
  const sides = [side(joints, 'Left', 1), side(joints, 'Right', -1)];
  const size = Hips.position.y / 0.94;
  const hipsFrom = Hips.node.position.clone();
  const hipsParent = new Matrix4().multiplyMatrices(root.matrixWorld.clone().invert(),
    Hips.node.parent.matrixWorld).invert();
  let last, lastSet, transition;

  return function update({ location, pose, animation, expression }, elapsed, dt, still = !elapsed && !dt) {
    const lying = animation === 'sleep' || pose === 'lying_down';
    const set = [location, lying].join('/');
    const key = [pose, animation, expression].join('/');
    if (key !== last || set !== lastSet) {
      // Blend actions on the same set. Cut directly to the next location,
      // so a seated or sleeping pose never floats in the air without its prop.
      transition = set === lastSet ? 0 : 1;
      lastSet = set;
      last = key;
      hipsFrom.copy(Hips.node.position);
      for (const joint of bones) joint.from.copy(joint.node.quaternion);
      for (const morph of face) morph.from = morph.node.morphTargetInfluences[morph.index];
    }
    transition = still ? 1 : Math.min(1, transition + dt / 0.38);
    const blend = ease(transition);
    const t = still ? 0 : elapsed;
    const walking = animation === 'walk' || pose === 'walking';
    const lean = pose === 'leaning' ? 1 : 0;
    const stride = t * 5.35 + 0.8;
    const breath = sin(t * 1.62 + 0.22 * sin(t * 0.64));
    const squat = animation === 'workout' ? (still ? 0.85 : (1 - cos(t * 2.5)) / 2) : 0;
    const sit = animation === 'sit_down' ? (still ? 1 : ease(t / 1.35)) :
      animation === 'stand_up' ? (still ? 0 : 1 - ease(t / 1.35)) : Number(pose === 'sitting');
    const fold = animation === 'cross_arms' ? (still ? 1 : ease(t / 0.95)) : Number(pose === 'arms_crossed');
    const look = animation === 'look_mirror';
    const touch = animation === 'touch_hair' ?
      (still ? 1 : ease(t % 5 / 1.15) * ease((3.9 - t % 5) / 1.1)) : 0;

    // Sit/stand keep both feet planted in front of a chair centred on z=0.
    // The centre of the pelvis reaches 11 cm above the seat or mattress.
    const seat = animation === 'stand_up' || animation === 'sit_down' || sit;
    // Rest on one leg with the other just ahead. Counter-rotate the rib
    // cage over the lifted hip, keeping both ankle targets fixed in place.
    const resting = !seat && !walking && !lying && !lean && animation !== 'workout' &&
      pose !== 'side' && pose !== 'back';
    const clearance = Math.max(0, 0.039 * volume('weight') + 0.02 * volume('hips') + 0.01 * volume('thighs'));
    const weight = resting ? 0.86 + 0.09 * sin(t * 0.86) + 0.05 * sin(t * 1.3) : 0;
    const shift = walking ? 0.025 * sin(stride) : resting ? -0.055 * weight : 0.006 * sin(t * 0.86);
    const base = Hips.position.clone();
    base.x += (shift + 0.042 * lean) * size;
    base.y += size * (walking ? -0.043 - 0.018 * cos(stride * 2) :
      0.002 - 0.014 * weight - 0.31 * squat - 0.025 * lean);
    base.y += sit * (0.45 + 0.11 * size - base.y);
    base.z += size * ((seat ? 0.365 * (1 - sit) : 0) - 0.23 * squat - 0.09 * lean);
    if (lying) base.set(-0.08, 0.45 + 0.12 * size, 0);
    const yaw = pose === 'back' ? PI : pose === 'side' ? PI / 2 : 0;
    const view = lying ? turn(-PI / 2, 0, PI / 2) : turn(0, yaw, 0);
    const hipYaw = walking ? -0.095 * cos(stride) : -0.07 * weight;
    const hipRotation = turn(0.05 * squat, hipYaw, resting ? -0.093 * weight : -shift);
    Hips.apply(hipRotation, base);
    const incline = 0.44 * squat + 0.24 * sin(sit * PI) + 0.055 * sit - 0.14 * lean;
    const twist = walking ? -1.4 * hipYaw : 0.02 * sin(0.9 * t) + 0.067 * weight;
    const roll = resting ? 0.078 * weight : shift;
    Spine.apply(turn(incline * 0.42, twist * 0.15, -0.015 * weight + 0.35 * roll));
    Spine1.apply(turn(incline * 0.8, twist * 0.55, 0.6 * roll));
    const chest = turn(incline - breath * 0.013, twist, roll + 0.07 * lean);
    Spine2.apply(chest);
    const gaze = look ? 0.29 * sin(t * 1.17) :
      0.13 * weight + 0.048 * sin(t) + 0.035 * sin(1.7 * t) - touch * 0.12;
    const nod = (expression === 'sad' ? 0.18 : 0.028) + 0.018 * sin(t * 1.75);
    // A short saccade to a new fixation, then hold. In the mirror, track the
    // reflection while the head slowly turns.
    const phase = t % 7.2;
    const glance = (start, end) => ease((phase - start) / 0.085) * ease((end - phase) / 0.085);
    const eyes = 0.062 * glance(1.6, 2.8) - 0.081 * glance(4.1, 5.82);
    moveEyes(eyes - (look ? 0.51 * gaze : 0), -0.031 + 0.06 * glance(4.7, 5.82), blend);
    Neck.apply(turn(incline * 0.65 + nod * 0.5, gaze * 0.3, 0.025 * touch));
    Head.apply(turn(incline * 0.27 + nod, gaze, 0.02 * cos(t) - 0.076 * weight + touch * 0.12 + (lying ? 0.13 : 0)));

    for (const part of sides) {
      const { sign: s, foot, arm, hand, shoulder, length } = part;
      const step = walking ? cos(stride) * s : 0;
      const lift = walking ? Math.max(0, -sin(stride) * s) : 0;
      const ankle = foot.position.clone();
      ankle.x = s * size * (walking ? 0.074 : 0.135 + 0.065 * squat + 0.03 * lean);
      ankle.y += size * (0.08 * lift * lift + (step < 0 ? 0.02 * lift : 0));
      if (lying) ankle.add(diff(base, Hips.position));
      ankle.z += size * (seat ? 0.365 : step * 0.24 + lean * 0.085 + 0.018 * s);
      if (resting) {
        ankle.x = s * size * (s > 0 ? 0.074 : 0.127);
        ankle.z += size * (s > 0 ? 0.118 : -0.025);
      }
      part.leg(ankle, v(s * (0.1 + squat * 0.35), 0, 1));
      foot.apply(turn(0.35 * lift - step * 0.17, s * (0.11 + squat * 0.13), 0));
      shoulder.apply(chest.clone().multiply(turn(0, -s * fold * 0.22, s * breath * 0.022)));

      // Wrist targets are relative to the shoulder. Fingers follow the
      // wrist, with separate forward and index-finger (thumb side) vectors.
      const start = arm.anchor();
      const swing = -0.37 * step;
      const wrist = v(s * 0.16, -(walking ? 0.91 : 0.95) * cos(swing),
        (walking ? 0.105 : 0.14) + sin(swing)).multiplyScalar(length);
      if (resting) {
        // Let each hand settle just forward of its thigh. Measure this from
        // the rig's hip, since arm lengths and silhouettes vary between actors.
        wrist.x = base.x - start.x + (s * (0.219 + clearance) - 0.034 * weight) * size;
        wrist.z += size * ((s > 0 ? 0.088 : 0.024) + 0.005 * breath);
        wrist.y += size * (s > 0 ? 0.032 : -0.007);
      }
      const pole = v(s * 0.24, -0.46, -1);
      const fingers = v(-s * 0.025, -1, 0.21 + swing);
      const thumb = v(s * 0.12 * weight, 0, 1);
      function gesture(amount, target, elbow, direction, across) {
        wrist.lerp(target, amount);
        pole.lerp(elbow, amount);
        fingers.lerp(direction, amount);
        thumb.lerp(across, amount);
      }
      if (squat) gesture(squat, v(-s * 0.19, -0.08, 0.95).multiplyScalar(length),
        v(s * 0.38, -1, -0.2), v(-s * 0.17, 0, 1), v(0, 1, 0));

      if (fold) gesture(fold, v(-s * 0.232, -0.184 + s * 0.042, 0.195 + s * 0.009).multiplyScalar(size),
        v(s, -0.7, 0.62), v(-s, s > 0 ? 0.35 : 0.15, s > 0 ? -0.43 : -1.1), v(0, 1, 0));
      wrist.applyQuaternion(chest).add(start);
      if (pose === 'hands_hips') {
        const hip = base.clone().add(v(s * (0.195 + clearance), 0.075, 0.047).multiplyScalar(size));
        gesture(1, hip, v(s, -0.28, -0.41), v(-s * 0.54, -0.48, 0.82), v(-s, 0.54, -0.75));
      }
      if (sit) {
        const lap = part.thigh.point.clone().lerp(part.knee.point, 0.61);
        lap.y += 0.134 * size;
        lap.x = 0.147 * s * size;
        gesture(sit, lap, v(s * 0.25, -1, -0.55), v(0, -0.32, 1), v(-s, 0.5, 0));
      }
      const palm = basis(fingers, thumb);
      if (touch && s > 0) {
        const target = v(0.145, 0.01 + sin(t * 3) * 0.021, 0.09 + 0.025 * cos(t * 2))
          .multiplyScalar(size).applyQuaternion(Head.rotation).add(Head.point);
        wrist.lerp(target, touch);
        pole.lerp(v(1, -0.6, 0.59), touch);
        palm.slerp(basis(v(-0.5, 1, -0.64), v(0, 0, -1)), touch);
        wrist.x += 0.125 * sin(PI * touch);
        wrist.z += 0.21 * sin(PI * touch);
      }
      part.reach(wrist, pole);
      palm.multiply(part.handBind);
      // Follow the forearm while lifting, then align the fingers with the hair.
      if (touch && s > 0) palm.slerp(joints.LeftForeArm.rotation, ease(touch * 4) * ease((1 - touch) * 3));
      hand.apply(palm);
      part.relax(1 - 0.76 * Math.max(sit, fold, squat, s > 0 ? touch : 0, Number(pose === 'hands_hips')));
    }

    Hips.node.position.copy(hipsFrom).lerp(base.applyMatrix4(hipsParent), blend);
    Hips.target.premultiply(view);
    for (const joint of bones) {
      if (joint.target) joint.node.quaternion.slerpQuaternions(joint.from, joint.target, blend);
    }
    animateFace(face, expression, animation, t, still, blend);
  };
}
