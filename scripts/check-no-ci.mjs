import { lstatSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const workflowsPath = fileURLToPath(new URL('../.github/workflows', import.meta.url))

try {
  lstatSync(workflowsPath)
  console.error(
    'check:no-ci 실패: .github/workflows 디렉터리(또는 파일)가 감지되었습니다. GitHub Actions CI 대신 로컬 검사(npm run check)와 pre-push 훅을 사용하세요.',
  )
  process.exit(1)
} catch (error) {
  if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
    console.log('check:no-ci 통과: .github/workflows 없음 확인')
    process.exit(0)
  }
  console.error('check:no-ci 오류: .github/workflows 확인 중 문제가 발생했습니다.', error)
  process.exit(1)
}
