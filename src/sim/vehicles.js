// Sizes and driving limits of each vehicle type, in metres and seconds.
// docs/SOURCES.md says which values are published and which are assumed.

const kmh = (v) => v / 3.6;

export const VEHICLE_TYPES = {
  motorbike: {
    length: 1.9, width: 0.8,
    speed: kmh(30), speedSd: kmh(4),
    accel: 1.6, brake: 2.0, hardBrake: 6.0,
    timeGap: 0.6, standGap: 0.4,
    sideGap: 0.15, sideGapPerSpeed: 0.05,
    cornerAccel: 2.5,
  },
  car: {
    length: 4.6, width: 1.8,
    speed: kmh(35), speedSd: kmh(4),
    accel: 1.4, brake: 2.0, hardBrake: 7.0,
    timeGap: 1.2, standGap: 1.2,
    sideGap: 0.2, sideGapPerSpeed: 0.04,
    cornerAccel: 2.0,
  },
  truck: {
    length: 7.0, width: 2.2,
    speed: kmh(30), speedSd: kmh(3),
    accel: 1.0, brake: 1.8, hardBrake: 6.0,
    timeGap: 1.4, standGap: 1.5,
    sideGap: 0.2, sideGapPerSpeed: 0.04,
    cornerAccel: 1.5,
  },
  bus: {
    length: 11.0, width: 2.5,
    speed: kmh(30), speedSd: kmh(3),
    accel: 0.9, brake: 1.5, hardBrake: 5.0,
    timeGap: 1.4, standGap: 1.5,
    sideGap: 0.2, sideGapPerSpeed: 0.04,
    cornerAccel: 1.2,
  },
};
