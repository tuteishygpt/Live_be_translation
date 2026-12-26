/**
 * Паслядоўная чарга сінтэзу. Больш новая эпоха той самай старонкі (перамотка,
 * стоп) адкідвае яе ранейшыя заданні, якія яшчэ не пачаліся.
 */
export function createSynthesisQueue(run) {
  const jobs = [];
  const epochs = new Map();
  let busy = false;

  const isStale = (job) => job.epoch < (epochs.get(job.pageId) ?? 0);

  async function pump() {
    if (busy) return;
    busy = true;
    while (jobs.length > 0) {
      const { job, resolve, reject } = jobs.shift();
      try {
        resolve(isStale(job) ? null : await run(job));
      } catch (err) {
        reject(err);
      }
    }
    busy = false;
  }

  return {
    add(job) {
      epochs.set(job.pageId, Math.max(job.epoch, epochs.get(job.pageId) ?? 0));
      return new Promise((resolve, reject) => {
        jobs.push({ job, resolve, reject });
        void pump();
      });
    },
  };
}
