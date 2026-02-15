local resourceName = GetCurrentResourceName()
local apiURL = "http://45.83.207.119:3000/apisofex/check-license"
local apiSecret = "5c2610fe9f5912a7afd4a038e9e7fa004f5882bb99780aa05e9a6acdd440759a" -- ควรเก็บใน .env หรือ config แยกต่างหาก

AddEventHandler('onResourceStart', function(res)
    if res ~= resourceName then return end

    -- ส่ง Request ไปเช็ค โดยไม่ต้องส่ง Key
    PerformHttpRequest(apiURL, function(errorCode, resultData, headers)
        if errorCode == 200 then
            local data = json.decode(resultData)
            if data and data.success then
                print("^2[License]^7 IP Verified Successfully!")
                -- ทำงานต่อ
            else
                print("^1[License Error]^7 " .. (data.message or "Unauthorized"))
                StopResource(resourceName)
            end
        else
            print("^1[License Error]^7 Could not connect to Auth Server.")
            StopResource(resourceName)
        end
    end, 'POST', json.encode({
        resource_name = resourceName,
        server_name = GetConvar("sv_hostname", "Unknown")
    }), { 
        ['Content-Type'] = 'application/json', 
        ['Authorization'] = apiSecret 
    })
end)