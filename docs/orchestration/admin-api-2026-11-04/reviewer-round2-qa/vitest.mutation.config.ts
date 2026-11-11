// Review-only mutation validation: transforms in memory; never writes product files.
import original from './vitest.targeted.config'
const mutation = process.env.REVIEW_MUTATION
const rules: Record<string, [string, string, string]> = {
  R1: ['/src/Live.tsx', 'if (prev && reviewedContentKey(prev) !== reviewedContentKey(d)) {', 'if (false) {'],
  R2: ['/src/Live.tsx', 'if (m.stale) setNeedsRefresh(true)', 'if (false) setNeedsRefresh(true)'],
  R3: ['/src/session.ts', "if (epoch !== this.epoch) {\n      // 로그아웃·만료와 겹쳐 이미 받은 새 리프레시 토큰: 설치하지 않고 서버에서 폐기한다(오래된 로그인 응답과 같은 처리).\n      void this.revoke(tokens.refreshToken)", 'if (epoch !== this.epoch) {'],
  R4: ['/src/adminApi.ts', "originalName: nstr(o, 'originalName', 'proof')", "originalName: str(o, 'originalName', 'proof')"],
}
if (!mutation || !rules[mutation]) throw Error('Set REVIEW_MUTATION=R1|R2|R3|R4')
const [suffix, before, after] = rules[mutation]
export default {
  ...original,
  plugins: [{
    name: 'review-only-remove-one-correction', enforce: 'pre' as const,
    transform(code: string, id: string) {
      if (!id.endsWith(suffix)) return
      if (code.split(before).length !== 2) throw Error(`Mutation ${mutation} requires exactly one matching source fragment`)
      return code.replace(before, after)
    },
  }, ...(original.plugins ?? [])],
  test: { ...original.test, include: ['src/Live.test.tsx', 'src/session.test.ts', 'src/adminApi.test.ts'] },
}
