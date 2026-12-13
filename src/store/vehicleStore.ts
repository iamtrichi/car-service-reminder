import { create } from 'zustand';
import { Vehicle, ServiceInterval, ServiceRecord, FuelRecord, VehicleDocument, Trip } from '../types';
import * as storage from '../services/storageService';

/** Forward-only mileage sync: bump vehicle.currentMileage to mileage (never rolls back) and persist only when it increased. */
function bumpVehicleMileage(vehicles: Vehicle[], vehicleId: string, mileage: number): Vehicle[] {
  if (!mileage) return vehicles;
  return vehicles.map(v => {
    if (v.id === vehicleId && mileage > v.currentMileage) {
      const updated = { ...v, currentMileage: mileage };
      storage.saveVehicle(updated);
      return updated;
    }
    return v;
  });
}

interface VehicleState {
  vehicles: Vehicle[];
  serviceIntervals: ServiceInterval[];
  serviceRecords: ServiceRecord[];
  fuelRecords: FuelRecord[];
  vehicleDocuments: VehicleDocument[];
  trips: Trip[];
  loading: boolean;

  loadData: () => void;
  addVehicle: (vehicle: Vehicle, intervals: ServiceInterval[]) => void;
  updateVehicle: (vehicle: Vehicle) => void;
  deleteVehicle: (id: string) => void;
  updateMileage: (vehicleId: string, mileage: number) => void;
  addMileage: (vehicleId: string, deltaKm: number) => void;
  updateLastParked: (vehicleId: string, data: { lat?: number; lng?: number; address?: string }) => void;
  addTrip: (trip: Trip) => void;
  verifyTrip: (tripId: string) => void;
  deleteTrip: (tripId: string, rollback?: boolean) => void;
  updateServiceInterval: (interval: ServiceInterval) => void;
  updateServiceIntervals: (vehicleId: string, intervals: ServiceInterval[]) => void;
  addServiceRecord: (record: ServiceRecord) => void;
  updateServiceRecord: (record: ServiceRecord) => void;
  deleteServiceRecord: (id: string) => void;
  performService: (intervalId: string, record: ServiceRecord) => void;
  addCustomInterval: (interval: ServiceInterval) => void;
  removeInterval: (id: string) => void;
  addFuelRecord: (record: FuelRecord) => void;
  updateFuelRecord: (record: FuelRecord) => void;
  deleteFuelRecord: (id: string) => void;
  addVehicleDocument: (document: VehicleDocument) => void;
  updateVehicleDocument: (document: VehicleDocument) => void;
  deleteVehicleDocument: (id: string) => void;
}

export const useVehicleStore = create<VehicleState>((set, get) => ({
  vehicles: [],
  serviceIntervals: [],
  serviceRecords: [],
  fuelRecords: [],
  vehicleDocuments: [],
  trips: [],
  loading: true,

  loadData: () => {
    const vehicles = storage.getVehicles();
    const serviceIntervals = storage.getServiceIntervals();
    const serviceRecords = storage.getServiceRecords();
    const fuelRecords = storage.getFuelRecords();
    const vehicleDocuments = storage.getVehicleDocuments();
    const trips = storage.getTrips();
    set({ vehicles, serviceIntervals, serviceRecords, fuelRecords, vehicleDocuments, trips, loading: false });
  },

  addVehicle: (vehicle: Vehicle, intervals: ServiceInterval[]) => {
    storage.saveVehicle(vehicle);
    storage.saveServiceIntervals(intervals);
    set(state => ({
      vehicles: [...state.vehicles, vehicle],
      serviceIntervals: [...state.serviceIntervals, ...intervals],
    }));
  },

  updateVehicle: (vehicle: Vehicle) => {
    storage.saveVehicle(vehicle);
    set(state => ({
      vehicles: state.vehicles.map(v => v.id === vehicle.id ? vehicle : v),
    }));
  },

  deleteVehicle: (id: string) => {
    storage.deleteVehicle(id);
    set(state => ({
      vehicles: state.vehicles.filter(v => v.id !== id),
      serviceIntervals: state.serviceIntervals.filter(i => i.vehicleId !== id),
      serviceRecords: state.serviceRecords.filter(r => r.vehicleId !== id),
      fuelRecords: state.fuelRecords.filter(fr => fr.vehicleId !== id),
      vehicleDocuments: state.vehicleDocuments.filter(d => d.vehicleId !== id),
      trips: state.trips.filter(t => t.vehicleId !== id),
    }));
  },

  updateMileage: (vehicleId: string, mileage: number) => {
    set(state => {
      const vehicles = state.vehicles.map(v =>
        v.id === vehicleId ? { ...v, currentMileage: mileage } : v
      );
      const vehicle = vehicles.find(v => v.id === vehicleId);
      if (vehicle) storage.saveVehicle(vehicle);
      return { vehicles };
    });
  },

  /** Forward-only helper used by automatic trip verification. */
  addMileage: (vehicleId: string, deltaKm: number) => {
    if (!deltaKm || deltaKm <= 0) return;
    set(state => {
      const vehicles = state.vehicles.map(v => {
        if (v.id === vehicleId) {
          const updated = {
            ...v,
            currentMileage: Math.max(v.currentMileage, Math.round(v.currentMileage + deltaKm)),
          };
          storage.saveVehicle(updated);
          return updated;
        }
        return v;
      });
      return { vehicles };
    });
  },

  updateLastParked: (vehicleId, data) => {
    set(state => {
      const vehicles = state.vehicles.map(v => {
        if (v.id === vehicleId) {
          const updated = {
            ...v,
            lastParkedAt: data.address ?? v.lastParkedAt,
            lastParkedLat: data.lat ?? v.lastParkedLat,
            lastParkedLng: data.lng ?? v.lastParkedLng,
          };
          storage.saveVehicle(updated);
          return updated;
        }
        return v;
      });
      return { vehicles };
    });
  },

  addTrip: (trip: Trip) => {
    storage.saveTrip(trip);
    set(state => ({ trips: [...state.trips, trip] }));
  },

  verifyTrip: (tripId: string) => {
    const trip = get().trips.find(t => t.id === tripId);
    if (!trip || trip.status === 'verified') return;
    const updated: Trip = {
      ...trip,
      status: 'verified',
      appliedAt: new Date().toISOString(),
    };
    storage.saveTrip(updated);
    set(state => ({
      trips: state.trips.map(t => (t.id === tripId ? updated : t)),
    }));
    get().addMileage(trip.vehicleId, trip.distanceKm);
  },

  deleteTrip: (tripId: string, rollback = false) => {
    const trip = get().trips.find(t => t.id === tripId);
    storage.deleteTrip(tripId);
    set(state => ({ trips: state.trips.filter(t => t.id !== tripId) }));
    if (!rollback || !trip || trip.status !== 'verified') return;
    set(state => {
      const vehicles = state.vehicles.map(v => {
        if (v.id === trip.vehicleId) {
          const updated = {
            ...v,
            currentMileage: Math.max(0, Math.round(v.currentMileage - trip.distanceKm)),
          };
          storage.saveVehicle(updated);
          return updated;
        }
        return v;
      });
      return { vehicles };
    });
  },

  updateServiceInterval: (interval: ServiceInterval) => {
    storage.saveServiceInterval(interval);
    set(state => ({
      serviceIntervals: state.serviceIntervals.map(i =>
        i.id === interval.id ? interval : i
      ),
    }));
  },

  updateServiceIntervals: (vehicleId: string, intervals: ServiceInterval[]) => {
    // Replace all intervals for this vehicle atomically
    storage.saveServiceIntervals(intervals);
    set(state => ({
      serviceIntervals: [
        ...state.serviceIntervals.filter(i => i.vehicleId !== vehicleId),
        ...intervals,
      ],
    }));
  },

  addServiceRecord: (record: ServiceRecord) => {
    storage.saveServiceRecord(record);
    set(state => ({
      serviceRecords: [...state.serviceRecords, record],
      vehicles: bumpVehicleMileage(state.vehicles, record.vehicleId, record.performedAtMileage),
    }));
  },

  updateServiceRecord: (record: ServiceRecord) => {
    storage.saveServiceRecord(record);
    set(state => ({
      serviceRecords: state.serviceRecords.map(r => r.id === record.id ? record : r),
      vehicles: bumpVehicleMileage(state.vehicles, record.vehicleId, record.performedAtMileage),
    }));
  },

  deleteServiceRecord: (id: string) => {
    storage.deleteServiceRecord(id);
    set(state => ({
      serviceRecords: state.serviceRecords.filter(r => r.id !== id),
    }));
  },

  performService: (intervalId: string, record: ServiceRecord) => {
    // Save the service record
    storage.saveServiceRecord(record);
    
    // Update the interval's last performed values
    set(state => {
      const intervals = state.serviceIntervals.map(i => {
        if (i.id === intervalId) {
          const updated = {
            ...i,
            lastPerformedMileage: record.performedAtMileage,
            lastPerformedDate: record.performedAtDate,
          };
          storage.saveServiceInterval(updated);
          return updated;
        }
        return i;
      });
      return {
        serviceIntervals: intervals,
        serviceRecords: [...state.serviceRecords, record],
        vehicles: bumpVehicleMileage(state.vehicles, record.vehicleId, record.performedAtMileage),
      };
    });
  },

  addCustomInterval: (interval: ServiceInterval) => {
    storage.saveServiceInterval(interval);
    set(state => ({
      serviceIntervals: [...state.serviceIntervals, interval],
    }));
  },

  removeInterval: (id: string) => {
    storage.deleteServiceInterval(id);
    set(state => ({
      serviceIntervals: state.serviceIntervals.filter(i => i.id !== id),
    }));
  },

  addFuelRecord: (record: FuelRecord) => {
    storage.saveFuelRecord(record);
    set(state => ({
      fuelRecords: [...state.fuelRecords, record],
      vehicles: bumpVehicleMileage(state.vehicles, record.vehicleId, record.odometer),
    }));
  },

  updateFuelRecord: (record: FuelRecord) => {
    storage.saveFuelRecord(record);
    set(state => ({
      fuelRecords: state.fuelRecords.map(r => r.id === record.id ? record : r),
      vehicles: bumpVehicleMileage(state.vehicles, record.vehicleId, record.odometer),
    }));
  },

  deleteFuelRecord: (id: string) => {
    storage.deleteFuelRecord(id);
    set(state => ({
      fuelRecords: state.fuelRecords.filter(r => r.id !== id),
    }));
  },

  addVehicleDocument: (document: VehicleDocument) => {
    storage.saveVehicleDocument(document);
    set(state => ({
      vehicleDocuments: [...state.vehicleDocuments, document],
    }));
  },

  updateVehicleDocument: (document: VehicleDocument) => {
    storage.saveVehicleDocument(document);
    set(state => ({
      vehicleDocuments: state.vehicleDocuments.map(d => d.id === document.id ? document : d),
    }));
  },

  deleteVehicleDocument: (id: string) => {
    storage.deleteVehicleDocument(id);
    set(state => ({
      vehicleDocuments: state.vehicleDocuments.filter(d => d.id !== id),
    }));
  },
}));