export const demos = [
  {
    name: 'Negative parity',
    bug: 'Negative even numbers are incorrectly reported as odd.',
    code: 'function isEven(number) {\n  return number >= 0 && number % 2 === 0;\n}',
    tests: [
      { args: [-2], expected: true },
      { args: [0], expected: true },
      { args: [-3], expected: false },
    ],
    fix: 'function isEven(number) {\n  return number % 2 === 0;\n}',
  },
  {
    name: 'Off-by-one sum',
    bug: 'The sum is one greater than expected.',
    code: 'function sum(numbers) {\n  return numbers.reduce((total, number) => total + number, 1);\n}',
    tests: [
      { args: [[2, 3]], expected: 5 },
      { args: [[]], expected: 0 },
      { args: [[-4]], expected: -4 },
    ],
    fix: 'function sum(numbers) {\n  return numbers.reduce((total, number) => total + number, 0);\n}',
  },
  {
    name: 'Clamp upper bound',
    bug: 'Clamping a value above the maximum returns the value instead of the maximum.',
    code: 'function clamp(value, min, max) {\n  return Math.max(value, min);\n}',
    tests: [
      { args: [12, 0, 10], expected: 10 },
      { args: [-1, 0, 10], expected: 0 },
      { args: [4, 0, 10], expected: 4 },
    ],
    fix: 'function clamp(value, min, max) {\n  return Math.min(Math.max(value, min), max);\n}',
  },
];
