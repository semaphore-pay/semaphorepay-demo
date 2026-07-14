import { useEffect, useState, useCallback } from "react"
import { useSemaphorePayStore } from "@semaphore-pay/client/react"
import { type Plan, type Product, type Feature, type FeatureInput } from "@semaphore-pay/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Check, Crown, Zap, RefreshCw, Loader2, Settings, Save, Zap as ZapIcon, UserPlus } from "lucide-react"
import { cn } from "@/lib/utils"

const DEFAULT_CONFIG = {
  baseUrl: "https://api.semaphorepay.tech",
  apiKey: "sem_pk_test_3a118c8952ae4b928757851eedc5b953",
  collectionId: "col_bc2ff9001be141068e5dd0ea52370820",
}

const STORAGE_KEY = "semaphore-demo-config"
const USER_STORAGE_KEY = "semaphore-demo-user"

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

function loadUser(): { userId: string; email: string } | null {
  try {
    const stored = localStorage.getItem(USER_STORAGE_KEY)
    if (stored) return JSON.parse(stored)
  } catch {}
  return null
}

function saveUser(userId: string, email: string) {
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify({ userId, email }))
}

function clearUser() {
  localStorage.removeItem(USER_STORAGE_KEY)
}

export default function App() {
  const { client, ready, customerId, subscribed, subscriptionStatus, initialize, setCustomerId, setSubscriptionStatus, error, reset } = useSemaphorePayStore()

  const [userId, setUserId] = useState<string>("")
  const [email, setEmail] = useState<string>("")
  const [plans, setPlans] = useState<Plan[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [features, setFeatures] = useState<Feature[]>([])
  const [loading, setLoading] = useState(false)
  const [entitlements, setEntitlements] = useState<Record<string, { allowed: boolean; remaining: number | null; limit: number | null; unlimited: boolean }>>({})
  const [purchasing, setPurchasing] = useState<string | null>(null)
  const [purchasedProducts, setPurchasedProducts] = useState<Set<string>>(new Set())
  const [activeSubscriptionId, setActiveSubscriptionId] = useState<string | null>(null)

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
    const storedUser = loadUser()
    if (storedUser) {
      setUserId(storedUser.userId)
      setEmail(storedUser.email)
    }
  }, [initialize])

  useEffect(() => {
    if (ready && !customerId && !showConfig) {
      const storedUser = loadUser()
      const finalUserId = storedUser?.userId || generateRandomUserId()
      const finalEmail = storedUser?.email || generateRandomEmail(finalUserId)
      setUserId(finalUserId)
      setEmail(finalEmail)
      client?.createCustomer({ userId: finalUserId, email: finalEmail }).then((result: { id: string }) => {
        const id = (result as { id: string }).id
        if (id) {
          setCustomerId(id)
          saveUser(finalUserId, finalEmail)
        }
      }).catch((err) => console.error('[App] Create customer error:', err))
    }
  }, [ready, customerId, client, setCustomerId, showConfig])

  useEffect(() => {
    if (client && customerId) {
      client.listSubscriptions().then((res) => {
        const activeSub = res.subscriptions.find(
          (s) => s.status === "active" || s.status === "trialing" || s.status === "past_due"
        )
        if (activeSub) {
          setSubscriptionStatus(activeSub.status)
          setActiveSubscriptionId(activeSub.id)
        } else {
          setSubscriptionStatus(null)
          setActiveSubscriptionId(null)
        }
      }).catch((err) => console.error('[App] List subscriptions error:', err))
    }
  }, [client, customerId])

  useEffect(() => {
    if (client) {
      client.listPlans().then((p) => { setPlans(p) }).catch((err) => console.error('[App] List plans error:', err))
      client.listProducts().then((p) => { setProducts(p) }).catch((err) => console.error('[App] List products error:', err))
      client.listFeatures().then((f) => { setFeatures(f) }).catch((err) => console.error('[App] List features error:', err))
    }
  }, [client])

  useEffect(() => {
    if (client && customerId) {
      client.listPurchases().then((res) => {
        const ids = new Set(res.purchases.filter((p) => p.status === "completed").map((p) => p.productInternalId))
        setPurchasedProducts(ids)
      }).catch(() => {})
    }
  }, [client, customerId])

  const checkAllEntitlements = useCallback(async () => {
    if (!client || !customerId) return
    const featureIds = features.map((f) => f.id)
    if (featureIds.length === 0) return
    const results: Record<string, { allowed: boolean; remaining: number | null; limit: number | null; unlimited: boolean }> = {}
    for (const featureId of featureIds) {
      try {
        const result = await client.checkEntitlement({ customerId, featureId })
        const unlimited = result.balance?.unlimited ?? false
        results[featureId] = {
          allowed: result.allowed,
          remaining: unlimited ? null : (result.balance?.remaining ?? null),
          limit: unlimited ? null : (result.balance?.limit ?? null),
          unlimited,
        }
      } catch (err) {
        console.error(`[App] Entitlement check error for ${featureId}:`, err)
        results[featureId] = { allowed: false, remaining: null, limit: null, unlimited: false }
      }
    }
    setEntitlements(results)
  }, [client, customerId, features])

  useEffect(() => {
    if (customerId && features.length > 0) checkAllEntitlements()
  }, [customerId, features, checkAllEntitlements])

  const handleSubscribe = async (planId: string) => {
    if (!client || !customerId) return
    setLoading(true)
    try {
      const result = await client.subscribeToPlan({ customerId, planId })

      setSubscriptionStatus(result.status)

      if (result.checkout?.checkoutLink) {
        const newTab = window.open(result.checkout.checkoutLink, "_blank")
        if (!newTab || newTab.closed || typeof newTab.closed === 'undefined') {
          window.location.href = result.checkout.checkoutLink
        }

        if (result.nombaOrderReference) {
          const finalResult = await client.waitForPayment(result.nombaOrderReference, {
            onAttempt: () => {},
          })
          if (finalResult.status === "success" || finalResult.alreadyProcessed) {
            setSubscriptionStatus("active")
            client.listSubscriptions().then((res) => {
              const sub = res.subscriptions.find(
                (s) => s.status === "active" || s.status === "trialing" || s.status === "past_due"
              )
              if (sub) setActiveSubscriptionId(sub.id)
            })
            checkAllEntitlements()
          }
        }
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

      const checkoutLink = (result as any).checkout?.checkoutLink || (result as any).checkoutLink
      if (checkoutLink) {
        const newTab = window.open(checkoutLink, "_blank")
        if (!newTab || newTab.closed || typeof newTab.closed === 'undefined') {
          window.location.href = checkoutLink
        }

        const orderRef = (result as any).nombaOrderReference
        if (orderRef) {
          const finalResult = await client.waitForPayment(orderRef, {
            onAttempt: () => {},
          })
          if (finalResult.status === "success" || finalResult.alreadyProcessed) {
            setPurchasedProducts((prev) => new Set([...prev, productInternalId]))
            checkAllEntitlements()
          }
        }
      } else if ((result as any).status === "completed") {
        setPurchasedProducts((prev) => new Set([...prev, productInternalId]))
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

  const handleCreateTestUser = async () => {
    if (!client) return
    clearUser()
    const newUserId = generateRandomUserId()
    const newEmail = generateRandomEmail(newUserId)
    try {
      const result = await client.createCustomer({ userId: newUserId, email: newEmail })
      const id = (result as { id: string }).id
      if (id) {
        setCustomerId(id)
        saveUser(newUserId, newEmail)
        setUserId(newUserId)
        setEmail(newEmail)
        setSubscriptionStatus(null)
        setEntitlements({})
      }
    } catch (err) {
      console.error('[CreateUser] Error:', err)
    }
  }

  const handleCancelSubscription = async () => {
    if (!client || !activeSubscriptionId) return
    setLoading(true)
    try {
      await client.cancelSubscription(activeSubscriptionId)
      setSubscriptionStatus(null)
      setActiveSubscriptionId(null)
      setEntitlements({})
    } catch (err) {
      console.error('[Cancel] Error:', err)
    } finally {
      setLoading(false)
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
      <header className="border-b bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/60 sticky top-0 z-50">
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
            <Button variant="ghost" size="icon" onClick={handleCreateTestUser} title="Create new test user">
              <UserPlus className="h-4 w-4" />
            </Button>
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
                  {subscribed && (
                    <Button
                      variant="destructive"
                      className="w-full"
                      disabled={loading}
                      onClick={handleCancelSubscription}
                    >
                      {loading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Canceling...
                        </>
                      ) : (
                        "Cancel Subscription"
                      )}
                    </Button>
                  )}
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
                    disabled={purchasing === product.internalId || purchasedProducts.has(product.internalId)}
                    onClick={() => handlePurchase(product.internalId)}
                  >
                    {purchasing === product.internalId ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Processing...
                      </>
                    ) : purchasedProducts.has(product.internalId) ? (
                      "Purchased"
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
            {features.map((feature) => {
              const entitlement = entitlements[feature.id]
              const Icon = feature.type === "boolean" ? Crown : Zap
              return (
                <Card key={feature.id}>
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-2 mb-2">
                      <Icon className="h-5 w-5 text-primary" />
                      <span className="font-medium">{feature.name}</span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className={cn(entitlement?.allowed ? "text-green-600" : "text-red-600")}>
                          {entitlement?.allowed ? "Active" : "Inactive"}
                        </span>
                        {entitlement?.unlimited ? (
                          <span className="text-muted-foreground">Unlimited</span>
                        ) : entitlement?.limit != null && entitlement?.remaining != null ? (
                          <span className="text-muted-foreground">
                            {entitlement.remaining} / {entitlement.limit}
                          </span>
                        ) : null}
                      </div>
                      {!entitlement?.unlimited && entitlement?.limit != null && entitlement?.remaining != null && (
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
            {features.length === 0 && (
              <Card className="col-span-full text-center py-12">
                <CardContent>
                  <p className="text-muted-foreground">No features found. Create features in your Semaphore dashboard.</p>
                </CardContent>
              </Card>
            )}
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
