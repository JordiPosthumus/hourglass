// Local to Hourglass processes: remove the pinned SDK request timer while
// preserving explicit abort signals, including Stop and the one-hour boundary.
import {OpenAI} from '../vendor/pi-0.85.1/node_modules/openai/client.mjs';
OpenAI.prototype.fetchWithTimeout = async function(url, init, _ms, controller) {
  const {signal, method, ...options} = init || {};
  const abort = () => controller.abort(signal?.reason);
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, {once:true});
  const streaming = options.body instanceof ReadableStream ||
    (options.body !== null && typeof options.body === 'object' && Symbol.asyncIterator in options.body);
  return this.fetch.call(undefined, url, {
    signal:controller.signal, ...(streaming ? {duplex:'half'} : {}),
    method:'GET', ...options, ...(method ? {method:method.toUpperCase()} : {})
  });
};
