import { useEffect, useState, useCallback } from "react"
import { useSemaphorePayStore } from "@semaphore-pay/client/react"
import { type Plan, type Product, type FeatureInput } from "@semaphore-pay/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Check, Crown, Zap, Lock, Unlock, RefreshCw, Loader2, Settings, Save, Zap as ZapIcon } from "lucide-react"
import { cn } from "@/lib/utils"

const DEFAULT_CONFIG = {
  baseUrl: "https://api.semaphorepay.tech",
  apiKey: "sem_pk_test_55670b80796a4f9ebba5bc651015d655",
  collectionId: "col_e6948d763eaf4f1ca5f40547fb391f93",
}

const STORAGE_KEY = "semaphore-demo-config"

function generateRandomUserId(): string {
  return `user_${Math.random().toString(36).substring(2, 15)}`
}

function generateRandomEmail(userId: string): string {
  return `${userId}@example.com`
}

function loadConfig() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) return { ...DEFAULT_CONFIG, ...JSON.parse(stored) }
  } catch {}
  return DEFAULT_CONFIG
}

function saveConfig(config: typeof DEFAULT_CONFIG) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
}

export default function App() {
  const { client, ready, customerId, subscribed, subscriptionStatus, initialize, setCustomerId, error, reset } = useSemaphorePayStore()

  const [userId, setUserId] = useState<string>("")
  const [email, setEmail] = useState<string>("")
  const [plans, setPlans] = useState<Plan[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(false)
  const [entitlements, setEntitlements] = useState<Record<string, { allowed: boolean; remaining: number | null; limit: number | null }>>({})
  const [purchasing, setPurchasing] = useState<string | null>(null)

  const [showConfig, setShowConfig] = useState(false)
  const [config, setConfig] = useState(loadConfig)
  const [configSaving, setConfigSaving] = useState(false)

  const handleConfigSave = async () => {
    setConfigSaving(true)
    saveConfig(config)
    setShowConfig(false)
    reset()
    initialize(config)
    setConfigSaving(false)
  }

  useEffect(() => {
    const needsConfig = !localStorage.getItem(STORAGE_KEY)
    if (needsConfig) setShowConfig(true)
    initialize(config)
  }, [initialize])

  useEffect(() => {
    if (ready && !customerId && !showConfig) {
      const newUserId = generateRandomUserId()
      const newEmail = generateRandomEmail(newUserId)
      setUserId(newUserId)
      setEmail(newEmail)
      client?.createCustomer({ userId: newUserId, email: newEmail }).then((result) => {
        const id = (result as { id: string }).id
        if (id) setCustomerId(id)
      }).catch(console.error)
    }
  }, [ready, customerId, client, setCustomerId, showConfig])

  useEffect(() => {
    if (client) {
      client.listPlans().then(setPlans).catch(console.error)
      client.listProducts().then(setProducts).catch(console.error)
    }
  }, [client])

  const checkAllEntitlements = useCallback(async () => {
    if (!client || !customerId) return
    const features = ["pro_access", "api_calls", "storage_gb", "seats"]
    const results: Record<string, { allowed: boolean; remaining: number | null; limit: number | null }> = {}
    for (const feature of features) {
      try {
        const result = await client.checkEntitlement({ customerId, featureId: feature })
        results[feature] = {
          allowed: result.allowed,
          remaining: result.balance?.remaining ?? null,
          limit: result.balance?.limit ?? null,
        }
      } catch {
        results[feature] = { allowed: false, remaining: null, limit: null }
      }
    }
    setEntitlements(results)
  }, [client, customerId])

  useEffect(() => {
    if (customerId) checkAllEntitlements()
  }, [customerId, checkAllEntitlements])

  const handleSubscribe = async (planId: string) => {
    if (!client || !customerId) return
    setLoading(true)
    try {
      const result = await client.subscribeToPlan({ customerId, planId })
      console.log('[Subscribe] Full response:', result)
      console.log('[Subscribe] Status:', result.status)
      console.log('[Subscribe] Checkout:', result.checkout)
      console.log('[Subscribe] Nomba Order Ref:', result.nombaOrderReference)
      
      if (result.checkout?.checkoutLink) {
        console.log('[Subscribe] Opening checkout:', result.checkout.checkoutLink)
        window.open(result.checkout.checkoutLink, "_blank")
      } else if (result.status === "active") {
        alert("Already subscribed to this plan!")
      } else if (result.status === "trialing") {
        alert("Trial started! No payment required.")
      } else if (result.status === "pending_payment" && !result.checkout) {
        alert("Payment required but Nomba checkout not configured. Check server logs.")
      }
    } catch (err) {
      console.error('[Subscribe] Error:', err)
    } finally {
      setLoading(false)
    }
  }

  const handlePurchase = async (productInternalId: string) => {
    if (!client || !customerId) return
    setPurchasing(productInternalId)
    try {
      const result = await client.purchaseProduct({ customerId, productInternalId })
      console.log('[Purchase] Full response:', result)
      console.log('[Purchase] Checkout:', (result as any).checkout)
      console.log('[Purchase] Nomba Order Ref:', (result as any).nombaOrderReference)
      
      const checkoutLink = (result as any).checkout?.checkoutLink || (result as any).checkoutLink
      if (checkoutLink) {
        console.log('[Purchase] Opening checkout:', checkoutLink)
        // Try new tab first, fallback to same tab if blocked
        const newTab = window.open(checkoutLink, "_blank")
        if (!newTab || newTab.closed || typeof newTab.closed === 'undefined') {
          // Popup blocked - redirect in same tab
          window.location.href = checkoutLink
        }
      } else if ((result as any).status === "completed") {
        alert("Purchase completed!")
      } else {
        alert("Purchase initiated but no checkout link returned. Check console.")
      }
    } catch (err) {
      console.error('[Purchase] Error:', err)
    } finally {
      setPurchasing(null)
    }
  }

  const formatPrice = (amount: number, currency: string) => {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(amount / 100)
  }

  const getIntervalLabel = (interval: string) => {
    switch (interval) {
      case "monthly": return "/mo"
      case "yearly": return "/yr"
      case "test_15min": return "/15min (test)"
      default: return ""
    }
  }

  if (showConfig) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
              <ZapIcon className="h-6 w-6 text-primary" />
            </div>
            <CardTitle>Semaphore Pay Demo Setup</CardTitle>
            <CardDescription>Enter your API credentials to connect to Semaphore</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground space-y-1">
              <p>Get credentials at <a href="https://dash.semaphorepay.tech" target="_blank" rel="noopener" className="underline">dash.semaphorepay.tech</a></p>
              <p>Or run locally: <code>npx @semaphore-pay/cli dev</code></p>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Base URL</label>
              <Input
                value={config.baseUrl}
                onChange={(e) => setConfig({ ...config, baseUrl: e.target.value })}
                placeholder="https://api.semaphorepay.tech"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Public API Key</label>
              <Input
                type="password"
                value={config.apiKey}
                onChange={(e) => setConfig({ ...config, apiKey: e.target.value })}
                placeholder="sem_pk_test_..."
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Collection ID</label>
              <Input
                value={config.collectionId}
                onChange={(e) => setConfig({ ...config, collectionId: e.target.value })}
                placeholder="col_..."
              />
            </div>
            <Button className="w-full" onClick={handleConfigSave} disabled={configSaving}>
              {configSaving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" />
                  Save & Connect
                </>
              )}
            </Button>
            <p className="text-xs text-muted-foreground text-center">
              Defaults: semaphorepay.tech test environment (pre-filled)
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background font-sans antialiased">
      <header className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <Zap className="h-6 w-6 text-primary" />
            <span className="text-xl font-bold">Semaphore Pay Demo</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-md bg-muted text-sm">
              <span className="font-mono">{userId || "Loading..."}</span>
            </div>
            {customerId && (
              <Badge variant="secondary" className="gap-1">
                <Check className="h-3 w-3 text-green-500" />
                Customer: {customerId.slice(0, 12)}...
              </Badge>
            )}
            <Button variant="ghost" size="icon" onClick={() => setShowConfig(true)} title="Change credentials">
              <Settings className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto py-8 px-4 space-y-8">
        {error && (
          <div className="rounded-md bg-destructive/10 border border-destructive p-4 text-destructive text-sm">
            {error}
          </div>
        )}

        <section>
          <h2 className="text-2xl font-bold mb-4">Subscription Plans</h2>
          <p className="text-muted-foreground mb-6">Choose a plan to subscribe. Test plans expire in 15 minutes.</p>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <Card key={plan.id} className={cn("relative", subscribed && subscriptionStatus === "active" && "ring-2 ring-primary")}>
                {plan.badge && (
                  <div className="absolute -top-3 left-3">
                    <Badge variant="default" className="text-xs">{plan.badge}</Badge>
                  </div>
                )}
                <CardHeader>
                  <CardTitle className="text-lg">{plan.name}</CardTitle>
                  <CardDescription>{plan.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold">{formatPrice(plan.priceAmount, plan.priceCurrency)}</span>
                    <span className="text-muted-foreground">{getIntervalLabel(plan.interval)}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">(Nomba shows amount in kobo: {plan.priceAmount.toLocaleString()} = {formatPrice(plan.priceAmount, plan.priceCurrency)})</p>
                  <div className="space-y-2">
                    {plan.features.map((f: FeatureInput) => (
                      <div key={f.featureId} className="flex items-center gap-2 text-sm">
                        <Check className="h-4 w-4 text-green-500" />
                        <span>{f.featureId}{f.type === "limit" && f.limit ? ` (${f.limit})` : ""}</span>
                      </div>
                    ))}
                  </div>
                  <Button
                    className="w-full"
                    disabled={loading || subscribed}
                    onClick={() => handleSubscribe(plan.id)}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Processing...
                      </>
                    ) : subscribed ? (
                      "Subscribed"
                    ) : (
                      plan.ctaText || "Subscribe"
                    )}
                  </Button>
                  {plan.interval === "test_15min" && (
                    <p className="text-xs text-muted-foreground text-center">
                      ⚡ Test subscription expires in 15 minutes
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
            {plans.length === 0 && (
              <Card className="col-span-full text-center py-12">
                <CardContent>
                  <p className="text-muted-foreground">No plans found. Create plans in your Semaphore dashboard.</p>
                </CardContent>
              </Card>
            )}
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-bold mb-4">One-Time Products</h2>
          <p className="text-muted-foreground mb-6">Purchase individual products without a subscription.</p>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <Card key={product.internalId}>
                <CardHeader>
                  <CardTitle className="text-lg">{product.name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-baseline gap-2">
                    {product.priceAmount !== null ? (
                      <>
                        <span className="text-3xl font-bold">{formatPrice(product.priceAmount, product.priceCurrency)}</span>
                        <p className="text-xs text-muted-foreground">(Nomba shows amount in kobo: {product.priceAmount.toLocaleString()})</p>
                      </>
                    ) : (
                      <span className="text-3xl font-bold text-muted-foreground">Free</span>
                    )}
                    {product.priceInterval && <span className="text-muted-foreground">{product.priceInterval}</span>}
                  </div>
                  <div className="space-y-2">
                    {product.features.map((f: FeatureInput) => (
                      <div key={f.featureId} className="flex items-center gap-2 text-sm">
                        <Crown className="h-4 w-4 text-yellow-500" />
                        <span>{f.featureId}{f.type === "limit" && f.limit ? ` (${f.limit})` : ""}</span>
                      </div>
                    ))}
                  </div>
                  <Button
                    className="w-full"
                    disabled={purchasing === product.internalId}
                    onClick={() => handlePurchase(product.internalId)}
                  >
                    {purchasing === product.internalId ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Processing...
                      </>
                    ) : product.priceAmount === 0 ? (
                      "Get Free"
                    ) : (
                      "Purchase"
                    )}
                  </Button>
                </CardContent>
              </Card>
            ))}
            {products.length === 0 && (
              <Card className="col-span-full text-center py-12">
                <CardContent>
                  <p className="text-muted-foreground">No products found. Create products in your Semaphore dashboard.</p>
                </CardContent>
              </Card>
            )}
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-bold mb-4">Entitlements & Features</h2>
          <p className="text-muted-foreground mb-6">Current access levels for this customer.</p>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[
              { id: "pro_access", label: "Pro Access", icon: Crown, type: "boolean" as const },
              { id: "api_calls", label: "API Calls", icon: Zap, type: "limit" as const },
              { id: "storage_gb", label: "Storage (GB)", icon: Lock, type: "limit" as const },
              { id: "seats", label: "Team Seats", icon: Unlock, type: "limit" as const },
            ].map((feature) => {
              const entitlement = entitlements[feature.id]
              const Icon = feature.icon
              return (
                <Card key={feature.id}>
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-2 mb-2">
                      <Icon className="h-5 w-5 text-primary" />
                      <span className="font-medium">{feature.label}</span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className={cn(entitlement?.allowed ? "text-green-600" : "text-red-600")}>
                          {entitlement?.allowed ? "Active" : "Inactive"}
                        </span>
                        {entitlement?.limit != null && entitlement?.remaining != null && (
                          <span className="text-muted-foreground">
                            {entitlement.remaining} / {entitlement.limit}
                          </span>
                        )}
                      </div>
                      {entitlement?.limit != null && entitlement?.remaining != null && (
                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all"
                            style={{ width: `${((entitlement.limit - entitlement.remaining) / entitlement.limit) * 100}%` }}
                          />
                        </div>
                      )}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full mt-2"
                      onClick={() => client?.checkEntitlement({ customerId: customerId!, featureId: feature.id }).then(checkAllEntitlements)}
                    >
                      <RefreshCw className="mr-2 h-3 w-3" />
                      Refresh
                    </Button>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-bold mb-4">Debug Info</h2>
          <Card>
            <CardContent className="space-y-2 text-sm font-mono">
              <div>Customer ID: {customerId || "Not set"}</div>
              <div>User ID: {userId || "Not generated"}</div>
              <div>Email: {email || "Not generated"}</div>
              <div>Subscribed: {subscribed ? "Yes" : "No"}</div>
              <div>Status: {subscriptionStatus || "None"}</div>
              <div>Client Ready: {ready ? "Yes" : "No"}</div>
            </CardContent>
          </Card>
        </section>
      </main>

      <footer className="border-t py-6">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          Built with <a href="https://semaphorepay.tech" target="_blank" rel="noopener" className="underline">Semaphore Pay</a> & @semaphore-pay/client
        </div>
      </footer>
    </div>
  )
}