/**
 * @fileoverview Unit tests for BatchQueue generic batch accumulator.
 */

import { BatchQueue } from '../../src/transport/BatchQueue';

// Use fake timers to control setInterval behaviour.
beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('BatchQueue', () => {
  // -------------------------------------------------------------------------
  // Construction
  // -------------------------------------------------------------------------

  describe('constructor validation', () => {
    it('throws when maxSize < 1', () => {
      expect(
        () =>
          new BatchQueue<string>({
            maxSize: 0,
            flushIntervalMs: 500,
            onFlush: jest.fn(),
          }),
      ).toThrow(RangeError);
    });

    it('throws when flushIntervalMs < 10', () => {
      expect(
        () =>
          new BatchQueue<string>({
            maxSize: 10,
            flushIntervalMs: 5,
            onFlush: jest.fn(),
          }),
      ).toThrow(RangeError);
    });
  });

  // -------------------------------------------------------------------------
  // Basic enqueue / flush
  // -------------------------------------------------------------------------

  describe('enqueue and manual flush', () => {
    it('enqueues items and increments size', () => {
      const queue = new BatchQueue<number>({
        maxSize: 10,
        flushIntervalMs: 1000,
        onFlush: jest.fn(),
      });

      queue.enqueue(1);
      queue.enqueue(2);
      queue.enqueue(3);

      expect(queue.size).toBe(3);
    });

    it('flush returns all enqueued items', () => {
      const onFlush = jest.fn();
      const queue = new BatchQueue<string>({
        maxSize: 10,
        flushIntervalMs: 1000,
        onFlush,
      });

      queue.enqueue('a');
      queue.enqueue('b');
      queue.enqueue('c');

      const items = queue.flush();
      expect(items).toEqual(['a', 'b', 'c']);
    });

    it('queue is empty after flush', () => {
      const queue = new BatchQueue<string>({
        maxSize: 10,
        flushIntervalMs: 1000,
        onFlush: jest.fn(),
      });

      queue.enqueue('hello');
      queue.flush();

      expect(queue.size).toBe(0);
    });

    it('flush on empty queue returns empty array and does not call onFlush', () => {
      const onFlush = jest.fn();
      const queue = new BatchQueue<string>({
        maxSize: 10,
        flushIntervalMs: 1000,
        onFlush,
      });

      const result = queue.flush();
      expect(result).toEqual([]);
      expect(onFlush).not.toHaveBeenCalled();
    });

    it('onFlush callback is invoked with the flushed items', () => {
      const onFlush = jest.fn();
      const queue = new BatchQueue<number>({
        maxSize: 10,
        flushIntervalMs: 1000,
        onFlush,
      });

      queue.enqueue(42);
      queue.enqueue(99);
      queue.flush();

      expect(onFlush).toHaveBeenCalledTimes(1);
      expect(onFlush).toHaveBeenCalledWith([42, 99]);
    });
  });

  // -------------------------------------------------------------------------
  // Size-based auto-flush
  // -------------------------------------------------------------------------

  describe('size-based auto-flush', () => {
    it('auto-flushes when maxSize is reached', () => {
      const onFlush = jest.fn();
      const queue = new BatchQueue<number>({
        maxSize: 3,
        flushIntervalMs: 10_000,
        onFlush,
      });

      queue.enqueue(1);
      queue.enqueue(2);
      // Third enqueue should trigger the flush.
      queue.enqueue(3);

      expect(onFlush).toHaveBeenCalledTimes(1);
      expect(onFlush).toHaveBeenCalledWith([1, 2, 3]);
      expect(queue.size).toBe(0);
    });

    it('continues accepting items after a size flush', () => {
      const onFlush = jest.fn();
      const queue = new BatchQueue<number>({
        maxSize: 2,
        flushIntervalMs: 10_000,
        onFlush,
      });

      queue.enqueue(1);
      queue.enqueue(2); // flush
      queue.enqueue(3);
      queue.enqueue(4); // flush again

      expect(onFlush).toHaveBeenCalledTimes(2);
      expect(onFlush).toHaveBeenNthCalledWith(1, [1, 2]);
      expect(onFlush).toHaveBeenNthCalledWith(2, [3, 4]);
    });
  });

  // -------------------------------------------------------------------------
  // Interval-based auto-flush
  // -------------------------------------------------------------------------

  describe('interval-based auto-flush', () => {
    it('auto-flushes on interval when items are present', () => {
      const onFlush = jest.fn();
      const queue = new BatchQueue<string>({
        maxSize: 100,
        flushIntervalMs: 500,
        onFlush,
      });

      queue.start();
      queue.enqueue('x');
      queue.enqueue('y');

      // Advance time past the flush interval.
      jest.advanceTimersByTime(600);

      expect(onFlush).toHaveBeenCalledTimes(1);
      expect(onFlush).toHaveBeenCalledWith(['x', 'y']);
    });

    it('does NOT call onFlush on interval when queue is empty', () => {
      const onFlush = jest.fn();
      const queue = new BatchQueue<string>({
        maxSize: 100,
        flushIntervalMs: 200,
        onFlush,
      });

      queue.start();
      jest.advanceTimersByTime(1000);

      expect(onFlush).not.toHaveBeenCalled();
    });

    it('stops auto-flush after stop() is called', () => {
      const onFlush = jest.fn();
      const queue = new BatchQueue<string>({
        maxSize: 100,
        flushIntervalMs: 100,
        onFlush,
      });

      queue.start();
      queue.enqueue('item');
      queue.stop();

      jest.advanceTimersByTime(500);

      // Interval was cleared — onFlush should NOT have been triggered by timer.
      expect(onFlush).not.toHaveBeenCalled();
    });

    it('fires multiple times over multiple intervals', () => {
      const onFlush = jest.fn();
      const queue = new BatchQueue<number>({
        maxSize: 100,
        flushIntervalMs: 300,
        onFlush,
      });

      queue.start();

      queue.enqueue(1);
      jest.advanceTimersByTime(350); // first flush

      queue.enqueue(2);
      jest.advanceTimersByTime(350); // second flush

      expect(onFlush).toHaveBeenCalledTimes(2);
    });
  });

  // -------------------------------------------------------------------------
  // isRunning
  // -------------------------------------------------------------------------

  describe('isRunning', () => {
    it('is false before start()', () => {
      const queue = new BatchQueue<string>({
        maxSize: 10,
        flushIntervalMs: 500,
        onFlush: jest.fn(),
      });
      expect(queue.isRunning).toBe(false);
    });

    it('is true after start()', () => {
      const queue = new BatchQueue<string>({
        maxSize: 10,
        flushIntervalMs: 500,
        onFlush: jest.fn(),
      });
      queue.start();
      expect(queue.isRunning).toBe(true);
      queue.stop();
    });

    it('is false after stop()', () => {
      const queue = new BatchQueue<string>({
        maxSize: 10,
        flushIntervalMs: 500,
        onFlush: jest.fn(),
      });
      queue.start();
      queue.stop();
      expect(queue.isRunning).toBe(false);
    });
  });
});
