/* Pure score model shared by the map and unit tests. */
var populationScoreModel = (function () {
  const defaults = Object.freeze({weight:60, exponent:0.75, floor:100000, divisor:10});
  const thresholds = Object.freeze([0.3,1,3,10,30]);
  function settings(input) {
    input = input || {};
    const bounds = {weight:[0,100], exponent:[0,1], floor:[1,1000000], divisor:[1,50]};
    const result = {};
    Object.keys(defaults).forEach(key => {
      const v = input[key];
      result[key] = v == null || v === '' || !Number.isFinite(Number(v)) ? defaults[key]
        : Math.max(bounds[key][0], Math.min(bounds[key][1], Number(v)));
    });
    return result;
  }
  function score(artists, scrobbles, population, input) {
    if (!Number.isFinite(population) || population <= 0) return null;
    const s = settings(input);
    return (s.weight/100 * Math.max(0, Number(artists)||0) + (1-s.weight/100) * Math.max(0, Number(scrobbles)||0)/s.divisor)
      / Math.pow(Math.max(population,s.floor)/1000000,s.exponent);
  }
  function tier(value) {
    if (value == null || !Number.isFinite(value) || value < 0) return -1;
    return value === 0 ? 0 : 1 + thresholds.filter(t => value >= t).length;
  }
  function format(value) {
    return value == null ? 'Unavailable' : value > 0 && value < 0.01 ? '<0.01'
      : value.toLocaleString(undefined,{maximumFractionDigits:2});
  }
  return {defaults,thresholds,settings,score,tier,format};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = populationScoreModel;
