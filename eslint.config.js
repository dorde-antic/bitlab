import js from '@eslint/js'
import ts from 'typescript-eslint'
export default [
  { ignores: ['dist/**'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ['src/engine/**/*.ts', 'src/components/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            'react',
            'react/*',
            'react-dom',
            'react-dom/*',
            '**/learn/*',
            '**/ui/*',
            '**/storage/*',
          ],
        },
      ],
    },
  },
]
