const roots: Record<string, string> = {
  mazzi: "1CsEUDymhHhwySG-Wj8sykHTO2xkBJrou",
  borgese: "11jMSMRm74pT6iNUeJo_m3EspIKVW6BUg",
  finardi: "1z54EIBkFe_wYiFv-tMqwSEShqjcKo-Bw",
  condiviso: "17F9oS3khWo3Kgt2sdeAaAwXR-71wgWY8",
};
const folderType = "application/vnd.google-apps.folder";
const safeImage = /^image\/(jpeg|png|webp|gif|avif|bmp|tiff|heic|heif)$/;
const driveId = /^[a-zA-Z0-9_-]{1,128}$/;
const origin = "https://mazzipa-star.github.io";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, apikey",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
};
let googleToken: { value: string; expires: number } | undefined;

function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function googleAccess() {
  if (googleToken && googleToken.expires > Date.now()) return googleToken.value;
  const secret = Deno.env.get("DRIVE_SERVICE_ACCOUNT");
  if (!secret) return null;
  const {client_email, private_key} = JSON.parse(secret);
  const now = Math.floor(Date.now() / 1000);
  const tokenUrl = "https://oauth2.googleapis.com/token";
  const encoder = new TextEncoder();
  const claims = {iss: client_email, aud: tokenUrl, scope: "https://www.googleapis.com/auth/drive.readonly", iat: now, exp: now + 3600};
  const unsigned = [ {alg:"RS256",typ:"JWT"}, claims ].map(data => encode(encoder.encode(JSON.stringify(data)))).join(".");
  const pkcs8 = Uint8Array.from(atob(private_key.replace(/-----[^-]+-----|\s/g, "")), x => x.charCodeAt(0));
  const algorithm = {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"};
  const key = await crypto.subtle.importKey("pkcs8", pkcs8, algorithm, false, ["sign"]);
  const signature = await crypto.subtle.sign(algorithm, key, encoder.encode(unsigned));
  const response = await fetch(tokenUrl, {
    method:"POST",
    body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:unsigned + "." + encode(new Uint8Array(signature))}),
  });
  if (!response.ok) throw new Error("Google authentication failed");
  const {access_token, expires_in} = await response.json();
  googleToken = {value: access_token, expires: Date.now() + (expires_in - 60) * 1000};
  return googleToken.value;
}

function reply(status: number, error: string) {
  return Response.json({error}, {status, headers});
}

async function googleFile(token: string, id: string, params: Record<string,string>) {
  const url = new URL("https://www.googleapis.com/drive/v3/files" + (id ? "/" + id : ""));
  url.search = new URLSearchParams(params).toString();
  return await fetch(url, {headers:{Authorization:"Bearer " + token}});
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, {status:204, headers});
  if (req.method !== "GET") return reply(405,"Metodo non consentito.");
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return reply(401,"Accedi al sito.");
  const query = new URL(req.url).searchParams;
  const branch = query.get("branch") ?? "";
  const root = Object.hasOwn(roots, branch) ? roots[branch] : "";
  const id = query.get("id") || root;
  const action = query.get("action") ?? "list";
  if (!root || !driveId.test(id) || !["list","photo"].includes(action)) return reply(400,"Ricerca non valida.");

  try {
    const supabase = Deno.env.get("SUPABASE_URL");
    const apiHeaders = {Authorization:authorization, apikey:Deno.env.get("SUPABASE_ANON_KEY")!};
    const user = await fetch(supabase + "/auth/v1/user", {headers:apiHeaders});
    if (user.status === 401 || user.status === 403) return reply(401,"Accedi al sito.");
    if (!user.ok) return reply(503,"Accesso temporaneamente indisponibile.");
    const {id:userId} = await user.json();
    const grants = await fetch(supabase + "/rest/v1/archive_memberships?select=branch&branch=eq." + branch + "&user_id=eq." + encodeURIComponent(userId), {headers:apiHeaders});
    if (!grants.ok) return reply(503,"Permessi temporaneamente indisponibili.");
    if (!(await grants.json()).length) return reply(403,"Questo archivio non è assegnato al tuo account.");
    const token = await googleAccess();
    if (!token) return reply(503,"Il collegamento a Drive è in configurazione.");

    const otherRoots = new Set(Object.values(roots).filter(value => value !== root));
    let current = id;
    let allowed = false;
    let mimeType = "";
    for (let depth = 0; depth < 64; depth++) {
      if (otherRoots.has(current)) break;
      if (current === root) {
        allowed = true;
        break;
      }
      const metadata = await googleFile(token, current, {fields:"parents,trashed,mimeType"});
      if (!metadata.ok) break;
      const item = await metadata.json();
      if (item.trashed || item.parents?.length !== 1 || !driveId.test(item.parents[0])) break;
      if (depth === 0) mimeType = item.mimeType;
      current = item.parents[0];
    }
    if (!allowed) return reply(404,"Contenuto non disponibile.");
    if (action === "photo") {
      if (!safeImage.test(mimeType)) return reply(404,"Foto non disponibile.");
      const photo = await googleFile(token,id,{alt:"media"});
      if (!photo.ok) return reply(502,"Foto temporaneamente indisponibile.");
      return new Response(photo.body,{headers:{...headers,"Content-Type":mimeType}});
    }
    if (id !== root && mimeType !== folderType) return reply(404,"Cartella non disponibile.");
    const params: Record<string,string> = {
      q:"'" + id + "' in parents and trashed = false",
      fields:"nextPageToken,files(id,name,description,mimeType)",
      pageSize:"1000",
    };
    const pageToken = query.get("pageToken");
    if (pageToken) params.pageToken = pageToken;
    const listing = await googleFile(token,"",params);
    if (!listing.ok) return reply(502,"Cartella temporaneamente indisponibile.");
    const {files = [],nextPageToken} = await listing.json();
    return Response.json({files:files.filter((file:{id:string;mimeType:string}) => !otherRoots.has(file.id) && (file.mimeType === folderType || safeImage.test(file.mimeType))),nextPageToken},{headers});
  } catch {
    return reply(502,"Archivio temporaneamente indisponibile.");
  }
});