import { startOfDay } from 'date-fns';
import { ErrorNoEncontrado, ErrorValidacion } from '../../../domain/errores';
import { compararMovimientos } from '../../../domain/finanzas';
import type { CambiosMovimiento, Movimiento, NuevoMovimiento } from '../../../domain/types';
import { cumpleFiltroMovimientos } from '../filtros';
import type { AlCambiar, AlError, Cancelar, DependenciasRepositorio, FiltroMovimientos, MovimientoRepository } from '../types';
import {
  sinIndefinidos,
  textoRequerido,
  validarFecha,
  validarMoneda,
  validarMonto,
  validarTipoMovimiento,
} from '../validacion';
import type { BitacoraDB } from './db';
import { observarConsulta } from './observar';

export class DexieMovimientoRepository implements MovimientoRepository {
  private readonly db: BitacoraDB;
  private readonly deps: DependenciasRepositorio;

  constructor(db: BitacoraDB, deps: DependenciasRepositorio) {
    this.db = db;
    this.deps = deps;
  }

  async obtener(id: string): Promise<Movimiento | undefined> {
    const movimiento = await this.db.movimientos.get(id);
    return movimiento && !movimiento.eliminadoEn ? movimiento : undefined;
  }

  async listar(filtro: FiltroMovimientos = {}): Promise<Movimiento[]> {
    const coleccion = filtro.proyectoId
      ? this.db.movimientos.where('proyectoId').equals(filtro.proyectoId)
      : this.db.movimientos.toCollection();
    const movimientos = await coleccion.filter((m) => cumpleFiltroMovimientos(m, filtro)).toArray();
    return movimientos.sort(compararMovimientos);
  }

  observar(filtro: FiltroMovimientos, alCambiar: AlCambiar<Movimiento[]>, alError?: AlError): Cancelar {
    return observarConsulta(() => this.listar(filtro), alCambiar, alError);
  }

  async crear(datos: NuevoMovimiento): Promise<Movimiento> {
    return this.db.transaction('rw', this.db.movimientos, this.db.proyectos, async () => {
      const ahora = this.deps.ahora();
      const movimiento: Movimiento = sinIndefinidos({
        id: this.deps.generarId(),
        proyectoId: await this.validarProyecto(datos.proyectoId),
        tipo: validarTipoMovimiento(datos.tipo),
        concepto: textoRequerido('concepto', datos.concepto),
        monto: validarMonto('monto', datos.monto),
        moneda: validarMoneda(datos.moneda),
        fecha: datos.fecha ? validarFecha('fecha', datos.fecha) : startOfDay(ahora).toISOString(),
        pagado: datos.pagado ?? true,
        createdAt: ahora.toISOString(),
        updatedAt: ahora.toISOString(),
      });
      await this.db.movimientos.add(movimiento);
      return movimiento;
    });
  }

  async actualizar(id: string, cambios: CambiosMovimiento): Promise<Movimiento> {
    return this.db.transaction('rw', this.db.movimientos, this.db.proyectos, async () => {
      const actual = await this.requerir(id);
      const siguiente: Movimiento = { ...actual, updatedAt: this.deps.ahora().toISOString() };

      if (cambios.proyectoId !== undefined) siguiente.proyectoId = await this.validarProyecto(cambios.proyectoId);
      if (cambios.tipo !== undefined) siguiente.tipo = validarTipoMovimiento(cambios.tipo);
      if (cambios.concepto !== undefined) siguiente.concepto = textoRequerido('concepto', cambios.concepto);
      if (cambios.monto !== undefined) siguiente.monto = validarMonto('monto', cambios.monto);
      if (cambios.moneda !== undefined) siguiente.moneda = validarMoneda(cambios.moneda);
      if (cambios.fecha !== undefined) siguiente.fecha = validarFecha('fecha', cambios.fecha);
      if (cambios.pagado !== undefined) siguiente.pagado = cambios.pagado;

      await this.db.movimientos.put(siguiente);
      return siguiente;
    });
  }

  async eliminar(id: string): Promise<void> {
    await this.db.transaction('rw', this.db.movimientos, async () => {
      const actual = await this.requerir(id);
      const ahora = this.deps.ahora().toISOString();
      await this.db.movimientos.put({ ...actual, eliminadoEn: ahora, updatedAt: ahora });
    });
  }

  async restaurar(id: string): Promise<Movimiento> {
    return this.db.transaction('rw', this.db.movimientos, this.db.proyectos, async () => {
      const actual = await this.db.movimientos.get(id);
      if (!actual) throw new ErrorNoEncontrado('movimiento', id);
      // Un movimiento no existe fuera de su proyecto: si el proyecto ya no está, no se restaura.
      await this.validarProyecto(actual.proyectoId);
      const { eliminadoEn: _, ...resto } = actual;
      const restaurado: Movimiento = { ...resto, updatedAt: this.deps.ahora().toISOString() };
      await this.db.movimientos.put(restaurado);
      return restaurado;
    });
  }

  private async requerir(id: string): Promise<Movimiento> {
    const movimiento = await this.obtener(id);
    if (!movimiento) throw new ErrorNoEncontrado('movimiento', id);
    return movimiento;
  }

  private async validarProyecto(proyectoId: string): Promise<string> {
    const proyecto = proyectoId ? await this.db.proyectos.get(proyectoId) : undefined;
    if (!proyecto || proyecto.eliminadoEn) {
      throw new ErrorValidacion('proyectoId', `No existe el proyecto ${proyectoId}`);
    }
    return proyectoId;
  }
}
