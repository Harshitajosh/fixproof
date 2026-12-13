export const demos = [
  {
    name: 'Negative parity',
    bug: 'Negative even numbers are incorrectly reported as odd.',
    code: 'function isEven(number) {\n  return number >= 0 && number % 2 === 0;\n}',
    args: [-2],
    expected: true,
    fix: 'function isEven(number) {\n  return number % 2 === 0;\n}',
  },
  {
    name: 'Off-by-one sum',
    bug: 'The sum is one greater than expected.',
    code: 'function sum(numbers) {\n  return numbers.reduce((total, number) => total + number, 1);\n}',
    args: [[2, 3]],
    expected: 5,
    fix: 'function sum(numbers) {\n  return numbers.reduce((total, number) => total + number, 0);\n}',
  },
];
