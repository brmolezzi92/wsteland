import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Namespace, Socket } from 'socket.io';
import { World } from '../world/World.js';
import { CONFIG } from '../config.js';
import { SPELLS, CLASSES } from '../shared/gameData.js';

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = resolve(here, '../../../web/public/data');
const spellsPath  = resolve(dataDir, 'spells.json');
const classesPath = resolve(dataDir, 'classes.json');

const spectating = new Map<string, number>();
export function getSpectators() { return spectating; }

export function setupAdminNamespace(ns: Namespace, world: World) {
  ns.use((socket, next) => {
    const token = socket.handshake.auth?.token ?? socket.handshake.query?.token;
    if (token !== CONFIG.adminToken) return next(new Error('unauthorized'));
    next();
  });

  ns.on('connection', (socket: Socket) => {
    socket.emit('hello', { ok: true });

    // ── Spectate ────────────────────────────────────────────────────────────
    socket.on('spectate',      (m: { zoneIdx: number }) => spectating.set(socket.id, m.zoneIdx));
    socket.on('spectate_stop', () => spectating.delete(socket.id));
    socket.on('disconnect',    () => spectating.delete(socket.id));

    // ── Kick ────────────────────────────────────────────────────────────────
    socket.on('kick', (m: { userId: string }) => {
      const p = world.getByUser(m.userId);
      if (p) ns.server.of('/game').to(p.socketId).disconnectSockets(true);
    });

    // ── Hechizos ────────────────────────────────────────────────────────────
    socket.on('get_spells', () => {
      socket.emit('spells', SPELLS);
    });

    socket.on('set_spell', (m: { spellId: string; field: string; value: unknown }) => {
      const sp = SPELLS[m.spellId];
      if (!sp) return;
      (sp as unknown as Record<string, unknown>)[m.field] = m.value;
      socket.emit('spells', SPELLS);
    });

    socket.on('save_spells', () => {
      try {
        writeFileSync(spellsPath, JSON.stringify(SPELLS, null, 2), 'utf8');
        socket.emit('save_ok', 'spells');
      } catch (e) {
        socket.emit('save_err', String(e));
      }
    });

    // ── Clases ──────────────────────────────────────────────────────────────
    socket.on('get_classes', () => {
      socket.emit('classes', CLASSES);
    });

    socket.on('set_class_spells', (m: { classId: string; spells: string[] }) => {
      if (CLASSES[m.classId]) {
        CLASSES[m.classId].spells = m.spells;
        socket.emit('classes', CLASSES);
      }
    });

    socket.on('set_class_stat', (m: { classId: string; field: string; value: unknown }) => {
      const cls = CLASSES[m.classId];
      if (!cls) return;
      if (m.field in cls.stats) {
        (cls.stats as unknown as Record<string, unknown>)[m.field] = m.value;
      }
      socket.emit('classes', CLASSES);
    });

    socket.on('save_classes', () => {
      try {
        writeFileSync(classesPath, JSON.stringify(CLASSES, null, 2), 'utf8');
        socket.emit('save_ok', 'classes');
      } catch (e) {
        socket.emit('save_err', String(e));
      }
    });

    // ── Config / Intervalos ─────────────────────────────────────────────────
    socket.on('get_config', () => {
      socket.emit('config', {
        tickRate:     CONFIG.tickRate,
        snapshotRate: CONFIG.snapshotRate,
        adminRate:    CONFIG.adminRate,
        spellCdCap:   CONFIG.spellCdCap,
      });
    });

    socket.on('set_config', (m: { field: string; value: unknown }) => {
      if (m.field === 'spellCdCap' && typeof m.value === 'number' && m.value > 0) {
        CONFIG.spellCdCap = m.value;
      }
      // tickRate/snapshotRate/adminRate requieren reiniciar los intervals — por ahora readonly
      socket.emit('config', {
        tickRate:     CONFIG.tickRate,
        snapshotRate: CONFIG.snapshotRate,
        adminRate:    CONFIG.adminRate,
        spellCdCap:   CONFIG.spellCdCap,
      });
    });
  });
}
